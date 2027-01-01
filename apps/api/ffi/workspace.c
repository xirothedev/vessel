// Workspace manifests are read relative to an operator-selected directory.
// Open one component at a time, refusing symlinks and non-regular files.
#include <fcntl.h>
#include <stdint.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include <errno.h>

int64_t vessel_manifest(const uint8_t *path, size_t len, uint8_t *out, size_t cap) {
    char buf[4096];
    if (len < 2 || len >= sizeof buf || path[0] != '/' || memchr(path, 0, len)) return -1;
    memcpy(buf, path, len);
    buf[len] = 0;
    int fd = open("/", O_RDONLY | O_CLOEXEC | O_DIRECTORY);
    if (fd < 0) return -1;
    char *p = buf + 1;
    int64_t result = -1;
    for (;;) {
        char *next = strchr(p, '/');
        if (next) *next++ = 0;
        if (!*p || !strcmp(p, ".") || !strcmp(p, "..")) goto done;
        int child = openat(fd, p, O_NOFOLLOW | O_RDONLY | O_NONBLOCK | O_CLOEXEC | (next ? O_DIRECTORY : 0));
        if (child < 0) {
            if (!next && errno == ENOENT) result = -2;
            goto done;
        }
        close(fd);
        fd = child;
        if (!next) break;
        p = next;
    }
    struct stat st;
    if (fstat(fd, &st)) goto done;
    // A zero-length output validates the directory without reading any data.
    if (!cap) {
        if (S_ISDIR(st.st_mode)) result = 0;
        goto done;
    }
    if (!S_ISREG(st.st_mode)) goto done;
    size_t used = 0;
    while (used < cap) {
        ssize_t n = read(fd, out + used, cap - used);
        if (n < 0) goto done;
        if (!n) break;
        used += n;
    }
    result = used;
done:
    close(fd);
    return result;
}
