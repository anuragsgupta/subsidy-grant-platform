package com.govgrants.subsidygrant.storage.service;

import com.govgrants.subsidygrant.storage.domain.StorageProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;

/** Fallback storage on the backend's local disk (dev/demo use). */
@Component
public class LocalDiskStorageAdapter implements StoragePort {

    private final Path root;

    public LocalDiskStorageAdapter(@Value("${app.storage.local-dir:./uploads}") String dir) {
        this.root = Path.of(dir).toAbsolutePath().normalize();
    }

    @Override public StorageProvider provider() { return StorageProvider.LOCAL; }

    @Override public boolean isAvailable() { return true; }

    @Override
    public void put(String key, byte[] bytes, String contentType) throws Exception {
        Path target = resolve(key);
        Files.createDirectories(target.getParent());
        Files.write(target, bytes);
    }

    @Override
    public byte[] get(String key) throws Exception {
        return Files.readAllBytes(resolve(key));
    }

    private Path resolve(String key) {
        Path p = root.resolve(key).normalize();
        if (!p.startsWith(root)) throw new IllegalArgumentException("Invalid storage key");
        return p;
    }
}
