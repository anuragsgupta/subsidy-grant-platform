package com.govgrants.subsidygrant.storage.service;

import com.govgrants.subsidygrant.storage.domain.StorageProvider;

/** Byte storage backend. Implementations: Supabase Storage (S3 API) and local disk. */
public interface StoragePort {
    StorageProvider provider();

    boolean isAvailable();

    void put(String key, byte[] bytes, String contentType) throws Exception;

    byte[] get(String key) throws Exception;
}
