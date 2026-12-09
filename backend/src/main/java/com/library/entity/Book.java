package com.library.entity;

import jakarta.persistence.*;
import lombok.*;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "books", indexes = {
        @Index(name = "idx_book_category", columnList = "category_id"),
        @Index(name = "idx_book_author", columnList = "author_id"),
        @Index(name = "idx_book_rating", columnList = "rating"),
        @Index(name = "idx_book_title", columnList = "title")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Book {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, unique = true)
    private String isbn;

    @Column(length = 4000)
    private String description;

    @Column(length = 1000)
    private String coverImage;

    private Double price;

    @Column(nullable = false)
    @Builder.Default
    private Integer totalCopies = 1;

    @Column(nullable = false)
    @Builder.Default
    private Integer availableCopies = 1;

    private Integer publishYear;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "category_id")
    private Category category;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "author_id")
    private Author author;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "publisher_id")
    private Publisher publisher;

    private String shelfLocation;

    @Builder.Default
    private Double rating = 4.8;

    // Ebook fields (file path kept private, never exposed publicly)
    @Column(name = "has_ebook")
    @Builder.Default
    private Boolean hasEbook = false;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "ebook_file_path", length = 500)
    private String ebookFilePath;

    @Column(name = "ebook_price")
    @Builder.Default
    private Double ebookPrice = 15000.0;

    @Column(name = "ebook_preview_pages")
    @Builder.Default
    private Integer ebookPreviewPages = 5;

    @Column(name = "ebook_total_pages")
    @Builder.Default
    private Integer ebookTotalPages = 0;

    @OneToMany(mappedBy = "book", cascade = CascadeType.ALL, orphanRemoval = true)
    @Builder.Default
    private List<Review> reviews = new ArrayList<>();
}
