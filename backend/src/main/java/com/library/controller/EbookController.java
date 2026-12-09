package com.library.controller;

import com.library.entity.User;
import com.library.service.AuthService;
import com.library.service.EbookService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/ebooks")
@RequiredArgsConstructor
public class EbookController {

    private final EbookService ebookService;
    private final AuthService authService;

    @GetMapping("/{bookId}/access")
    public ResponseEntity<Map<String, Object>> getAccess(@PathVariable Long bookId) {
        User current = authService.getCurrentUser();
        return ResponseEntity.ok(ebookService.getEbookAccessInfo(bookId, current));
    }

    @GetMapping("/{bookId}/pdf")
    public ResponseEntity<byte[]> streamProtectedPdf(
            @PathVariable Long bookId,
            @RequestParam(defaultValue = "preview") String mode
    ) throws IOException {
        User current = authService.getCurrentUser();
        byte[] pdfBytes = ebookService.loadProtectedPdfBytes(bookId, mode, current);

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_PDF);
        headers.set(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"smartlibrary-book-" + bookId + ".pdf\"");
        headers.setCacheControl(CacheControl.noStore());
        headers.set("X-Content-Type-Options", "nosniff");

        return ResponseEntity.ok().headers(headers).body(pdfBytes);
    }

    @PostMapping("/{bookId}/rent")
    public ResponseEntity<Map<String, Object>> rentEbook(
            @PathVariable Long bookId,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        User current = authService.getCurrentUser();
        int days = 7;
        if (body != null && body.get("days") != null) {
            days = Integer.parseInt(body.get("days").toString());
        }
        return ResponseEntity.ok(ebookService.createEbookRentalOrder(bookId, days, current));
    }

    @PatchMapping("/{bookId}/bookmark")
    public ResponseEntity<Map<String, Object>> saveBookmark(
            @PathVariable Long bookId,
            @RequestBody Map<String, Object> body
    ) {
        User current = authService.getCurrentUser();
        int page = body != null && body.get("page") != null
                ? Integer.parseInt(body.get("page").toString())
                : 1;
        return ResponseEntity.ok(ebookService.updateBookmark(bookId, page, current));
    }

    @PostMapping(value = "/{bookId}/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('PERM_BOOK_EDIT')")
    public ResponseEntity<Map<String, Object>> uploadEbook(
            @PathVariable Long bookId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "ebookPrice", required = false) Double ebookPrice,
            @RequestParam(value = "previewPages", required = false) Integer previewPages
    ) throws IOException {
        return ResponseEntity.ok(ebookService.uploadEbookPdf(bookId, file, ebookPrice, previewPages));
    }

    @DeleteMapping("/{bookId}")
    @PreAuthorize("hasAuthority('PERM_BOOK_EDIT')")
    public ResponseEntity<Map<String, Object>> deleteEbook(@PathVariable Long bookId) throws IOException {
        ebookService.removeEbook(bookId);
        return ResponseEntity.ok(Map.of("deleted", true, "bookId", bookId));
    }
}

