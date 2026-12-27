#include <sqlite3.h>
#include <stdint.h>
#include <string.h>
#include <stdlib.h>

/* Throwaway shim for Vessel ingest-query prototype. NOT production code.
 * Casts opaque pointers through uint64_t for Blood FFI.
 */

static void vdb_apply_pragmas(sqlite3 *db) {
    sqlite3_exec(db, "PRAGMA journal_mode=WAL;", NULL, NULL, NULL);
    sqlite3_exec(db, "PRAGMA synchronous=NORMAL;", NULL, NULL, NULL);
    sqlite3_exec(db, "PRAGMA foreign_keys=ON;", NULL, NULL, NULL);
    sqlite3_exec(db, "PRAGMA busy_timeout=5000;", NULL, NULL, NULL);
    sqlite3_exec(db, "PRAGMA temp_store=MEMORY;", NULL, NULL, NULL);
}

uint64_t vdb_open(const uint8_t *path_ptr, size_t path_len) {
    char *path = (char *)malloc(path_len + 1);
    if (!path) return 0;
    memcpy(path, path_ptr, path_len);
    path[path_len] = '\0';
    sqlite3 *db = NULL;
    int rc = sqlite3_open(path, &db);
    free(path);
    if (rc != SQLITE_OK) {
        if (db) sqlite3_close(db);
        return 0;
    }
    vdb_apply_pragmas(db);
    return (uint64_t)(uintptr_t)db;
}

void vdb_close(uint64_t dbh) {
    sqlite3 *db = (sqlite3 *)(uintptr_t)dbh;
    if (db) sqlite3_close(db);
}

int32_t vdb_exec(uint64_t dbh, const uint8_t *sql_ptr, size_t sql_len) {
    sqlite3 *db = (sqlite3 *)(uintptr_t)dbh;
    char *sql = (char *)malloc(sql_len + 1);
    if (!sql) return SQLITE_NOMEM;
    memcpy(sql, sql_ptr, sql_len);
    sql[sql_len] = '\0';
    char *err = NULL;
    int rc = sqlite3_exec(db, sql, NULL, NULL, &err);
    if (err) sqlite3_free(err);
    free(sql);
    return (int32_t)rc;
}

uint64_t vdb_prepare(uint64_t dbh, const uint8_t *sql_ptr, size_t sql_len) {
    sqlite3 *db = (sqlite3 *)(uintptr_t)dbh;
    sqlite3_stmt *stmt = NULL;
    int rc = sqlite3_prepare_v2(db, (const char *)sql_ptr, (int)sql_len, &stmt, NULL);
    if (rc != SQLITE_OK) {
        if (stmt) sqlite3_finalize(stmt);
        return 0;
    }
    return (uint64_t)(uintptr_t)stmt;
}

int32_t vdb_bind_text(uint64_t sth, int32_t idx, const uint8_t *ptr, size_t len) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return (int32_t)sqlite3_bind_text(stmt, idx, (const char *)ptr, (int)len, SQLITE_TRANSIENT);
}

int32_t vdb_bind_i64(uint64_t sth, int32_t idx, int64_t val) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return (int32_t)sqlite3_bind_int64(stmt, idx, (sqlite3_int64)val);
}

int32_t vdb_bind_double(uint64_t sth, int32_t idx, double val) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return (int32_t)sqlite3_bind_double(stmt, idx, val);
}

int32_t vdb_step(uint64_t sth) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return (int32_t)sqlite3_step(stmt);
}

int64_t vdb_column_i64(uint64_t sth, int32_t col) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return (int64_t)sqlite3_column_int64(stmt, col);
}

double vdb_column_double(uint64_t sth, int32_t col) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return sqlite3_column_double(stmt, col);
}

int64_t vdb_column_text_len(uint64_t sth, int32_t col) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    const unsigned char *t = sqlite3_column_text(stmt, col);
    if (!t) return -1;
    return (int64_t)sqlite3_column_bytes(stmt, col);
}

int64_t vdb_column_text_copy(uint64_t sth, int32_t col, uint8_t *out_ptr, size_t out_cap) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    const unsigned char *t = sqlite3_column_text(stmt, col);
    if (!t) return -1;
    int n = sqlite3_column_bytes(stmt, col);
    size_t to_copy = (size_t)n;
    if (to_copy > out_cap) to_copy = out_cap;
    memcpy(out_ptr, t, to_copy);
    return (int64_t)n; /* returns full length; caller checks truncation */
}

int32_t vdb_finalize(uint64_t sth) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    if (!stmt) return SQLITE_OK;
    return (int32_t)sqlite3_finalize(stmt);
}

int32_t vdb_reset(uint64_t sth) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return (int32_t)sqlite3_reset(stmt);
}

int32_t vdb_clear_bindings(uint64_t sth) {
    sqlite3_stmt *stmt = (sqlite3_stmt *)(uintptr_t)sth;
    return (int32_t)sqlite3_clear_bindings(stmt);
}

int64_t vdb_errmsg_copy(uint64_t dbh, uint8_t *out_ptr, size_t out_cap) {
    sqlite3 *db = (sqlite3 *)(uintptr_t)dbh;
    if (!db) return 0;
    const char *msg = sqlite3_errmsg(db);
    if (!msg) return 0;
    size_t n = strlen(msg);
    size_t to_copy = n;
    if (to_copy > out_cap) to_copy = out_cap;
    memcpy(out_ptr, msg, to_copy);
    return (int64_t)n;
}

int64_t vdb_changes(uint64_t dbh) {
    sqlite3 *db = (sqlite3 *)(uintptr_t)dbh;
    return (int64_t)sqlite3_changes(db);
}

int64_t vdb_last_insert_rowid(uint64_t dbh) {
    sqlite3 *db = (sqlite3 *)(uintptr_t)dbh;
    return (int64_t)sqlite3_last_insert_rowid(db);
}

int64_t vdb_total_changes(uint64_t dbh) {
    sqlite3 *db = (sqlite3 *)(uintptr_t)dbh;
    return (int64_t)sqlite3_total_changes64(db);
}
