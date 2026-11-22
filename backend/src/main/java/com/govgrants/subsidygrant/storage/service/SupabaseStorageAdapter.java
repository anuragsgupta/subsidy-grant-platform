package com.govgrants.subsidygrant.storage.service;

import com.govgrants.subsidygrant.storage.domain.StorageProvider;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.net.URI;

/** Supabase Storage through its S3-compatible endpoint (STORAGE_* env vars). */
@Slf4j
@Component
public class SupabaseStorageAdapter implements StoragePort {

    private final String bucket;
    private final S3Client client;

    public SupabaseStorageAdapter(@Value("${app.storage.endpoint:}") String endpoint,
                                  @Value("${app.storage.access-key:}") String accessKey,
                                  @Value("${app.storage.secret-key:}") String secretKey,
                                  @Value("${app.storage.bucket:}") String bucket,
                                  @Value("${app.storage.region:us-east-1}") String region) {
        this.bucket = bucket;
        S3Client built = null;
        if (!endpoint.isBlank() && !accessKey.isBlank() && !secretKey.isBlank() && !bucket.isBlank()) {
            try {
                built = S3Client.builder()
                        .endpointOverride(URI.create(endpoint))
                        .region(Region.of(region))
                        .credentialsProvider(StaticCredentialsProvider.create(
                                AwsBasicCredentials.create(accessKey, secretKey)))
                        .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true)
                                .chunkedEncodingEnabled(false).build())
                        .build();
            } catch (RuntimeException ex) {
                log.warn("Supabase storage disabled: {}", ex.getMessage());
            }
        } else {
            log.info("Supabase storage not configured; uploads use local disk");
        }
        this.client = built;
    }

    @Override public StorageProvider provider() { return StorageProvider.SUPABASE; }

    @Override public boolean isAvailable() { return client != null; }

    @Override
    public void put(String key, byte[] bytes, String contentType) {
        client.putObject(PutObjectRequest.builder().bucket(bucket).key(key).contentType(contentType).build(),
                RequestBody.fromBytes(bytes));
    }

    @Override
    public byte[] get(String key) {
        return client.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(key).build()).asByteArray();
    }

    @PreDestroy
    void close() {
        if (client != null) client.close();
    }
}
