// One easy handle per request: no pooled connections, redirects, proxies or cookies.
#include <arpa/inet.h>
#include <curl/curl.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <time.h>

struct document {
    uint8_t *data;
    size_t used, limit, headers;
    long lifetime, age;
    time_t date, expires;
    int private;
};

static int public_address(const struct sockaddr *addr) {
    if (addr->sa_family == AF_INET) {
        uint32_t a = ntohl(((const struct sockaddr_in *)addr)->sin_addr.s_addr);
        unsigned first = a >> 24, second = a >> 16;
        return first && first < 224 && first != 10 && first != 127 &&
            (a >> 22) != 0x191 && second != 0xa9fe && (a >> 20) != 0xac1 &&
            second != 0xc000 && second != 0xc0a8 && second != 0xc058 &&
            (a >> 17) != 0x6309 && (a >> 8) != 0xc63364 && (a >> 8) != 0xcb0071;
    }
    if (addr->sa_family != AF_INET6) return 0;
    const unsigned char *s = ((const struct sockaddr_in6 *)addr)->sin6_addr.s6_addr;
    // Global unicast only, excluding special-use, documentation and 6to4.
    return (s[0] & 0xe0) == 0x20 && !(s[0] == 0x20 && (s[1] == 2 ||
        (s[1] == 1 && (s[2] < 2 || (s[2] == 0xd && s[3] == 0xb8))))) &&
        !(s[0] == 0x3f && (s[1] & 0xf0) == 0xf0);
}

static curl_socket_t connect_public(void *ctx, curlsocktype purpose, struct curl_sockaddr *a) {
    (void)ctx;
    if (purpose != CURLSOCKTYPE_IPCXN || !public_address(&a->addr)) return CURL_SOCKET_BAD;
    return socket(a->family, a->socktype, a->protocol);
}

static size_t body(char *s, size_t size, size_t count, void *arg) {
    struct document *d = arg;
    size_t n = size * count;
    if (n > d->limit - d->used) return 0;
    memcpy(d->data + d->used, s, n);
    d->used += n;
    return n;
}

static long seconds(const char *s) {
    char *end;
    long value = strtol(s, &end, 10);
    return end == s || *end || value < 0 ? -1 : value;
}

static size_t header(char *s, size_t size, size_t count, void *arg) {
    struct document *d = arg;
    size_t n = size * count;
    char line[8192];
    if (n >= sizeof line || (d->headers += n) > 32768 || memchr(s, 0, n)) return 0;
    memcpy(line, s, n);
    line[n] = 0;
    line[strcspn(line, "\r\n")] = 0;
    if (!strncasecmp(line, "Cache-Control:", 14)) {
        char *save;
        for (char *p = strtok_r(line + 14, ",", &save); p; p = strtok_r(NULL, ",", &save)) {
            p += strspn(p, " \t");
            if (!strncasecmp(p, "max-age=", 8)) {
                if (d->lifetime >= 0 || (d->lifetime = seconds(p + 8)) < 0) d->private = 1;
            } else if (strcasecmp(p, "public") && strcasecmp(p, "must-revalidate")) d->private = 1;
        }
    } else if (!strncasecmp(line, "Age:", 4)) d->age = seconds(line + 4);
    else if (!strncasecmp(line, "Date:", 5)) d->date = curl_getdate(line + 5, NULL);
    else if (!strncasecmp(line, "Expires:", 8)) d->expires = curl_getdate(line + 8, NULL);
    else if (!strncasecmp(line, "Vary:", 5) || !strncasecmp(line, "Pragma:", 7)) d->private = 1;
    return n;
}

static long ttl(const struct document *d, time_t now) {
    if (d->private || d->age < 0 || d->date < 0) return 0;
    long age = d->age;
    if (d->date && now - d->date > age) age = now - d->date;
    long life = d->lifetime;
    if (life < 0) life = d->expires - (d->date ? d->date : now);
    if (life <= age) return 0;
    return life - age > 3600 ? 3600 : life - age;
}

// Result packs the document size in the low 32 bits and freshness seconds above it.
int64_t vessel_cimd(const uint8_t *url, size_t len, uint8_t *out, size_t cap) {
    char address[2049];
    if (len < 9 || len >= sizeof address || memchr(url, 0, len) || memcmp(url, "https://", 8)) return -1;
    memcpy(address, url, len);
    address[len] = 0;
    CURL *c = curl_easy_init();
    if (!c) return -1;
    int64_t result = -1;
    struct document d = {.data = out, .limit = cap, .lifetime = -1};
    long status;
    char *mime;
#define SET(k,v) if (curl_easy_setopt(c, CURLOPT_##k, v) != CURLE_OK) goto done
    SET(URL, address);
    SET(PROTOCOLS_STR, "https");
    SET(PROXY, "");
    SET(FOLLOWLOCATION, 0L);
    SET(SSL_VERIFYPEER, 1L);
    SET(SSL_VERIFYHOST, 2L);
    SET(NOSIGNAL, 1L);
    SET(CONNECTTIMEOUT_MS, 2000L);
    SET(TIMEOUT_MS, 4000L);
    SET(OPENSOCKETFUNCTION, connect_public);
    SET(WRITEFUNCTION, body);
    SET(WRITEDATA, &d);
    SET(HEADERFUNCTION, header);
    SET(HEADERDATA, &d);
    if (!(curl_version_info(CURLVERSION_NOW)->features & CURL_VERSION_ASYNCHDNS)) goto done;
    if (curl_easy_perform(c) != CURLE_OK || curl_easy_getinfo(c, CURLINFO_RESPONSE_CODE, &status) || status != 200 ||
        curl_easy_getinfo(c, CURLINFO_CONTENT_TYPE, &mime) || !mime || strncasecmp(mime, "application/json", 16) ||
        (mime[16] && mime[16] != ';')) goto done;
    result = ((int64_t)ttl(&d, time(NULL)) << 32) | d.used;
done:
    curl_easy_cleanup(c);
    return result;
}
