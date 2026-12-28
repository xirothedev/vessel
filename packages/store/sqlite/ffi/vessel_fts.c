// Vessel SQLite FTS5 ranking seam (ADR-0004). bsqlite stores and matches FTS5 tables but does not
// implement the FTS5 auxiliary functions bm25()/snippet(). This seam opens the same database
// file read-only through the system libsqlite3 and runs one ranked SELECT. It never writes.
#include <sqlite3.h>
#include <stdint.h>
#include <string.h>
#include <stdlib.h>

#define VFTS_MAX_SQL 8192
#define VFTS_MAX_ARG 8192
#define VFTS_MAX_PARAMS 48

static int copy_cstr(char *dst, size_t cap, const uint8_t *src, size_t len) {
    if (len + 1 > cap) return 0;
    memcpy(dst, src, len);
    dst[len] = 0;
    return memchr(dst, 0, len) == NULL;
}

// Opens `path` read-only (query_only). Returns a handle or 0.
uint64_t vessel_fts_open(const uint8_t *path, size_t path_len) {
    char p[VFTS_MAX_ARG];
    sqlite3 *db = NULL;
    if (!copy_cstr(p, sizeof p, path, path_len)) return 0;
    if (sqlite3_open_v2(p, &db, SQLITE_OPEN_READONLY | SQLITE_OPEN_NOMUTEX, NULL) != SQLITE_OK) {
        sqlite3_close(db);
        return 0;
    }
    sqlite3_busy_timeout(db, 2000);
    sqlite3_exec(db, "PRAGMA query_only=1", NULL, NULL, NULL);
    return (uint64_t)(uintptr_t)db;
}

void vessel_fts_close(uint64_t h) {
    if (h != 0) sqlite3_close_v2((sqlite3 *)(uintptr_t)h);
}

// Runs `sql` (must be one read-only SELECT yielding (INTEGER id, REAL score)). `arg` holds up to
// VFTS_MAX_PARAMS text parameters separated by 0x1f; parameter k binds to `?k`. Fills up to `cap` rows. Returns the row count, or a negative SQLite code.
int32_t vessel_fts_rank(uint64_t h, const uint8_t *sql, size_t sql_len, const uint8_t *arg,
                        size_t arg_len, int64_t *ids, size_t ids_len, double *scores,
                        size_t scores_len) {
    char q[VFTS_MAX_SQL];
    sqlite3_stmt *st = NULL;
    size_t cap = ids_len < scores_len ? ids_len : scores_len;
    int32_t n = 0;
    int rc;
    if (h == 0 || !copy_cstr(q, sizeof q, sql, sql_len)) return -SQLITE_MISUSE;
    if (arg_len > VFTS_MAX_ARG) return -SQLITE_TOOBIG;
    rc = sqlite3_prepare_v2((sqlite3 *)(uintptr_t)h, q, -1, &st, NULL);
    if (rc != SQLITE_OK) return -rc;
    if (!sqlite3_stmt_readonly(st) || sqlite3_column_count(st) != 2) {
        sqlite3_finalize(st);
        return -SQLITE_MISUSE;
    }
    rc = SQLITE_OK;
    {
        size_t start = 0, i;
        int idx = 1;
        for (i = 0; i <= arg_len && rc == SQLITE_OK && arg_len > 0; i++) {
            if (i == arg_len || arg[i] == 0x1f) {
                if (idx > VFTS_MAX_PARAMS) { rc = SQLITE_TOOBIG; break; }
                rc = sqlite3_bind_text(st, idx++, (const char *)arg + start, (int)(i - start), SQLITE_TRANSIENT);
                start = i + 1;
            }
        }
    }
    while (rc == SQLITE_OK && (size_t)n < cap) {
        rc = sqlite3_step(st);
        if (rc != SQLITE_ROW) break;
        ids[n] = sqlite3_column_int64(st, 0);
        scores[n] = sqlite3_column_double(st, 1);
        n++;
        rc = SQLITE_OK;
    }
    sqlite3_finalize(st);
    if (rc != SQLITE_OK && rc != SQLITE_DONE && rc != SQLITE_ROW) return -rc;
    return n;
}
