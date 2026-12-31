// A fresh, credential-free process for each execute. The socket carries one
// line per turn. Never pass program text, credentials or file paths as argv.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static int64_t millis(void) {
    struct timespec t;
    if (clock_gettime(CLOCK_MONOTONIC, &t)) return -1;
    return t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

typedef struct {
    pid_t pid;
    int fd;
    int64_t deadline, parent_start, child_cpu, cpu_ms;
} worker;

static int64_t cpu_millis(clockid_t id) {
    struct timespec t;
    if (clock_gettime(id, &t)) return -1;
    return t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

// Count parent thread work and, on Linux, the full sidecar process including startup.
int64_t vessel_js_budget(int64_t handle) {
    worker *w = (worker *)(intptr_t)handle;
    int64_t now = millis(), parent = cpu_millis(CLOCK_THREAD_CPUTIME_ID);
    if (now < 0 || now >= w->deadline || parent < w->parent_start) return 0;
#ifdef __linux__
    clockid_t id;
    if (!clock_getcpuclockid(w->pid, &id)) {
        int64_t current = cpu_millis(id);
        if (current > w->child_cpu) w->child_cpu = current;
    }
#endif
    return parent - w->parent_start + w->child_cpu < w->cpu_ms;
}
int64_t vessel_js_open(uint64_t wall_ms, uint64_t cpu_ms) {
    const char *bun = getenv("VESSEL_MCP_BUN");
    const char *script = getenv("VESSEL_MCP_SANDBOX");
    if (!bun || !script || *bun != '/' || *script != '/') return 0;
    char *argv[] = {(char *)bun, "--no-env-file", (char *)script, NULL};
    char *env[] = {NULL};
    worker *w = calloc(1, sizeof *w);
    if (!w) return 0;
    int fds[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, fds)) { free(w); return 0; }
    w->deadline = millis() + wall_ms;
    w->parent_start = cpu_millis(CLOCK_THREAD_CPUTIME_ID);
    w->cpu_ms = cpu_ms;
    w->pid = fork();
    if (!w->pid) {
        alarm((wall_ms + 999) / 1000);
        struct rlimit cpu = {(cpu_ms + 999) / 1000, (cpu_ms + 999) / 1000};
        if (setrlimit(RLIMIT_CPU, &cpu) || dup2(fds[1], 0) < 0 || dup2(fds[1], 1) < 0) _exit(125);
        int devnull = open("/dev/null", O_WRONLY);
        if (devnull < 0 || dup2(devnull, 2) < 0) _exit(125);
#ifdef __linux__
        if (close_range(3, ~0U, 0)) _exit(125);
#else
        closefrom(3);
#endif
        execve(bun, argv, env);
        _exit(126);
    }
    close(fds[1]);
    w->fd = fds[0];
    if (w->pid < 0) { close(w->fd); free(w); return 0; }
#ifdef __APPLE__
    int one = 1;
    setsockopt(w->fd, SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof one);
#endif
    return (intptr_t)w;
}

static int ready(worker *w, short events) {
    struct pollfd p = {w->fd, events, 0};
    int64_t remaining = w->deadline - millis();
    return vessel_js_budget((intptr_t)w) && remaining > 0 && poll(&p, 1, (int)remaining) > 0 && (p.revents & events);
}

int64_t vessel_js_turn(int64_t handle, const uint8_t *in, size_t size, uint8_t *out, size_t cap) {
    worker *w = (worker *)(intptr_t)handle;
    while (size) {
        if (!ready(w, POLLOUT)) return -1;
        ssize_t n = send(w->fd, in, size, MSG_DONTWAIT | MSG_NOSIGNAL);
        if (n <= 0) return -1;
        in += n;
        size -= n;
    }
    size_t pos = 0;
    while (pos < cap && ready(w, POLLIN)) {
        ssize_t n = recv(w->fd, out + pos, cap - pos, MSG_DONTWAIT);
        if (n <= 0) return -1;
        pos += n;
        if (out[pos - 1] == '\n') return pos - 1;
    }
    return -1;
}

void vessel_js_close(int64_t handle) {
    worker *w = (worker *)(intptr_t)handle;
    kill(w->pid, SIGKILL);
    close(w->fd);
    while (waitpid(w->pid, NULL, 0) < 0 && errno == EINTR) {}
    free(w);
}
