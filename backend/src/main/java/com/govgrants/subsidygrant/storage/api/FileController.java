package com.govgrants.subsidygrant.storage.api;

import com.govgrants.subsidygrant.common.api.CurrentActor;
import com.govgrants.subsidygrant.common.domain.ActorContext;
import com.govgrants.subsidygrant.common.exception.ResourceNotFoundException;
import com.govgrants.subsidygrant.storage.service.FileAccessRule;
import com.govgrants.subsidygrant.storage.service.StorageService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Streams stored files to authorised users only (AC-DOC-01.4). */
@RestController
@RequestMapping("/api/v1/files")
@Tag(name = "Files", description = "Download uploaded documents, photos and evidence")
public class FileController {

    private final StorageService storage;
    private final List<FileAccessRule> rules;

    public FileController(StorageService storage, List<FileAccessRule> rules) {
        this.storage = storage;
        this.rules = rules;
    }

    @GetMapping("/{fileId}/content")
    @Operation(summary = "Download a file")
    public ResponseEntity<byte[]> content(@PathVariable UUID fileId,
                                          @RequestParam(defaultValue = "false") boolean download,
                                          HttpServletRequest http) {
        ActorContext actor = CurrentActor.require(http);
        boolean allowed = actor.hasRole("ADMIN") || rules.stream().anyMatch(r -> r.canView(fileId, actor));
        if (!allowed) throw new ResourceNotFoundException("File not found: " + fileId);
        StorageService.FileContent content = storage.load(fileId);
        ContentDisposition disposition = (download ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(content.file().getOriginalFilename()).build();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(content.file().getContentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(content.bytes());
    }
}
