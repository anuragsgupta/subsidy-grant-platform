package com.govgrants.subsidygrant.storage.service;

import com.govgrants.subsidygrant.common.exception.BadRequestException;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.storage.domain.StorageProvider;
import com.govgrants.subsidygrant.storage.domain.StoredFile;
import com.govgrants.subsidygrant.storage.repository.StoredFileRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.Set;
import java.util.UUID;

/**
 * Validates uploads (magic bytes, size), stores bytes in Supabase Storage with local-disk fallback,
 * and records metadata in {@code stored_file}.
 */
@Slf4j
@Service
public class StorageService {

    public static final long MAX_BYTES = 5L * 1024 * 1024;
    public static final Set<String> IMAGES = Set.of("image/jpeg", "image/png");
    public static final Set<String> DOCUMENTS = Set.of("image/jpeg", "image/png", "application/pdf");

    public record FileContent(StoredFile file, byte[] bytes) {}

    private final SupabaseStorageAdapter supabase;
    private final LocalDiskStorageAdapter local;
    private final StoredFileRepository repository;

    public StorageService(SupabaseStorageAdapter supabase, LocalDiskStorageAdapter local,
                          StoredFileRepository repository) {
        this.supabase = supabase;
        this.local = local;
        this.repository = repository;
    }

    @Transactional
    public StoredFile store(MultipartFile file, Set<String> allowedTypes, String folder, UUID uploadedBy) {
        if (file == null || file.isEmpty()) throw new BadRequestException("FILE_REQUIRED", "A file is required");
        if (file.getSize() > MAX_BYTES) throw new BadRequestException("FILE_TOO_LARGE", "Maximum file size is 5 MB");
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception e) {
            throw new BadRequestException("FILE_UNREADABLE", "Could not read the uploaded file");
        }
        String contentType = detectType(bytes);
        if (contentType == null || !allowedTypes.contains(contentType)) {
            throw new BadRequestException("FILE_TYPE_NOT_ALLOWED", "Allowed file types: " + String.join(", ", allowedTypes));
        }
        String ext = switch (contentType) { case "application/pdf" -> ".pdf"; case "image/png" -> ".png"; default -> ".jpg"; };
        String key = folder + "/" + LocalDate.now() + "/" + UUID.randomUUID() + ext;

        StorageProvider used = StorageProvider.LOCAL;
        if (supabase.isAvailable()) {
            try {
                supabase.put(key, bytes, contentType);
                used = StorageProvider.SUPABASE;
            } catch (Exception ex) {
                log.warn("Supabase upload failed, falling back to local disk: {}", ex.getMessage());
            }
        }
        if (used == StorageProvider.LOCAL) {
            try {
                local.put(key, bytes, contentType);
            } catch (Exception ex) {
                throw new IllegalStateException("File storage failed", ex);
            }
        }
        return repository.save(StoredFile.builder().storageProvider(used).storageKey(key)
                .originalFilename(sanitize(file.getOriginalFilename())).contentType(contentType)
                .sizeBytes(bytes.length).sha256(sha256(bytes)).uploadedBy(uploadedBy).build());
    }

    @Transactional(readOnly = true)
    public FileContent load(UUID fileId) {
        StoredFile file = repository.findById(fileId)
                .orElseThrow(() -> new ResourceNotFoundException("File not found: " + fileId));
        StoragePort port = file.getStorageProvider() == StorageProvider.SUPABASE ? supabase : local;
        try {
            return new FileContent(file, port.get(file.getStorageKey()));
        } catch (Exception ex) {
            throw new ResourceNotFoundException("File content unavailable: " + fileId);
        }
    }

    static String detectType(byte[] b) {
        if (b.length >= 4 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F') return "application/pdf";
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return "image/png";
        return null;
    }

    private static String sanitize(String name) {
        if (name == null || name.isBlank()) return "upload";
        String base = name.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1).replaceAll("[^A-Za-z0-9._ -]", "_");
        return base.length() > 200 ? base.substring(base.length() - 200) : base;
    }

    private static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
