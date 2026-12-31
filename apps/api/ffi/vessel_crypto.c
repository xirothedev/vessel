// Vessel audited crypto seam behind apps/api/crypto_ffi.blood. Uses OpenSSL 3 libcrypto
// (CSPRNG, SHA-256, constant-time compare); base64url is a small validation codec over bytes.
#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <stdint.h>
#include <stddef.h>
#include <string.h>

int32_t vessel_crypto_random(uint8_t *out, size_t out_len) {
    if (out_len == 0) return 1;
    if (out == NULL) return 0;
    if (out_len > INT32_MAX) return 0;
    return RAND_bytes(out, (int)out_len) == 1 ? 1 : 0;
}

int32_t vessel_crypto_sha256(const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    if (out == NULL || out_len < 32) return 0;
    if (data_len > 0 && data == NULL) return 0;
    EVP_MD_CTX *ctx = EVP_MD_CTX_new();
    if (ctx == NULL) return 0;
    unsigned int n = 0;
    int ok = EVP_DigestInit_ex(ctx, EVP_sha256(), NULL) == 1
        && EVP_DigestUpdate(ctx, data, data_len) == 1
        && EVP_DigestFinal_ex(ctx, out, &n) == 1
        && n == 32;
    EVP_MD_CTX_free(ctx);
    return ok ? 1 : 0;
}

int32_t vessel_crypto_ct_equal(const uint8_t *a, size_t a_len, const uint8_t *b, size_t b_len) {
    if (a_len != b_len) return 0;
    if (a_len == 0) return 1;
    if (a == NULL || b == NULL) return 0;
    return CRYPTO_memcmp(a, b, a_len) == 0 ? 1 : 0;
}

static const char B64URL[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

int64_t vessel_crypto_b64url_encode(const uint8_t *data, size_t data_len, uint8_t *out, size_t out_len) {
    size_t need = (data_len / 3) * 4 + (data_len % 3 == 0 ? 0 : (data_len % 3 == 1 ? 2 : 3));
    if (out_len < need) return -1;
    size_t i = 0, o = 0;
    while (i + 3 <= data_len) {
        uint32_t v = ((uint32_t)data[i] << 16) | ((uint32_t)data[i + 1] << 8) | data[i + 2];
        out[o++] = (uint8_t)B64URL[(v >> 18) & 63];
        out[o++] = (uint8_t)B64URL[(v >> 12) & 63];
        out[o++] = (uint8_t)B64URL[(v >> 6) & 63];
        out[o++] = (uint8_t)B64URL[v & 63];
        i += 3;
    }
    size_t rem = data_len - i;
    if (rem == 1) {
        uint32_t v = (uint32_t)data[i] << 16;
        out[o++] = (uint8_t)B64URL[(v >> 18) & 63];
        out[o++] = (uint8_t)B64URL[(v >> 12) & 63];
    } else if (rem == 2) {
        uint32_t v = ((uint32_t)data[i] << 16) | ((uint32_t)data[i + 1] << 8);
        out[o++] = (uint8_t)B64URL[(v >> 18) & 63];
        out[o++] = (uint8_t)B64URL[(v >> 12) & 63];
        out[o++] = (uint8_t)B64URL[(v >> 6) & 63];
    }
    return (int64_t)o;
}

static int b64val(uint8_t c) {
    if (c >= 'A' && c <= 'Z') return c - 'A';
    if (c >= 'a' && c <= 'z') return c - 'a' + 26;
    if (c >= '0' && c <= '9') return c - '0' + 52;
    if (c == '-') return 62;
    if (c == '_') return 63;
    return -1;
}

int64_t vessel_crypto_b64url_decode(const uint8_t *text, size_t text_len, uint8_t *out, size_t out_len) {
    if (text_len > 0 && text == NULL) return -1;
    if (text_len % 4 == 1) return -1;
    size_t need = (text_len / 4) * 3 + (text_len % 4 == 0 ? 0 : text_len % 4 - 1);
    if (out_len < need) return -1;
    size_t i = 0, o = 0;
    while (i + 4 <= text_len) {
        int a = b64val(text[i]), b = b64val(text[i + 1]), c = b64val(text[i + 2]), d = b64val(text[i + 3]);
        if (a < 0 || b < 0 || c < 0 || d < 0) return -1;
        uint32_t v = ((uint32_t)a << 18) | ((uint32_t)b << 12) | ((uint32_t)c << 6) | (uint32_t)d;
        out[o++] = (uint8_t)((v >> 16) & 255);
        out[o++] = (uint8_t)((v >> 8) & 255);
        out[o++] = (uint8_t)(v & 255);
        i += 4;
    }
    size_t rem = text_len - i;
    if (rem == 2) {
        int a = b64val(text[i]), b = b64val(text[i + 1]);
        if (a < 0 || b < 0 || (b & 15) != 0) return -1;
        out[o++] = (uint8_t)((a << 2) | (b >> 4));
    } else if (rem == 3) {
        int a = b64val(text[i]), b = b64val(text[i + 1]), c = b64val(text[i + 2]);
        if (a < 0 || b < 0 || c < 0 || (c & 3) != 0) return -1;
        uint32_t v = ((uint32_t)a << 12) | ((uint32_t)b << 6) | (uint32_t)c;
        out[o++] = (uint8_t)((v >> 10) & 255);
        out[o++] = (uint8_t)((v >> 2) & 255);
    }
    return (int64_t)o;
}
