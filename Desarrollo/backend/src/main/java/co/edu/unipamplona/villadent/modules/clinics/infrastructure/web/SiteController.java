package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteSnapshot;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.site.SiteVersion;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.DiscardSiteDraftUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetSiteUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ListSiteVersionsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.PublishSiteUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.RestoreSiteVersionUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SaveSiteDraftUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UploadSiteImageUseCase;
import co.edu.unipamplona.villadent.shared.security.CurrentUser;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** The staff edits the public landing page of its own clinic (spec RF20). */
@RestController
@RequestMapping("/api/v1/clinic/site")
public class SiteController {

    private final GetSiteUseCase getSite;
    private final SaveSiteDraftUseCase saveDraft;
    private final PublishSiteUseCase publishSite;
    private final DiscardSiteDraftUseCase discardDraft;
    private final UploadSiteImageUseCase uploadImage;
    private final ListSiteVersionsUseCase listVersions;
    private final RestoreSiteVersionUseCase restoreVersion;
    private final CurrentUser currentUser;
    private final SiteDocumentParser documentParser;

    public SiteController(
            GetSiteUseCase getSite,
            SaveSiteDraftUseCase saveDraft,
            PublishSiteUseCase publishSite,
            DiscardSiteDraftUseCase discardDraft,
            UploadSiteImageUseCase uploadImage,
            ListSiteVersionsUseCase listVersions,
            RestoreSiteVersionUseCase restoreVersion,
            CurrentUser currentUser,
            SiteDocumentParser documentParser) {
        this.getSite = getSite;
        this.saveDraft = saveDraft;
        this.publishSite = publishSite;
        this.discardDraft = discardDraft;
        this.uploadImage = uploadImage;
        this.listVersions = listVersions;
        this.restoreVersion = restoreVersion;
        this.currentUser = currentUser;
        this.documentParser = documentParser;
    }

    @GetMapping
    public SiteResponse get() {
        return toResponse(getSite.get(TenantContext.requireClinicId()));
    }

    @PutMapping("/draft")
    public SiteResponse saveDraft(@Valid @RequestBody SaveSiteDraftRequest request) {
        return toResponse(saveDraft.save(
                TenantContext.requireClinicId(), documentParser.parse(request.content()), request.draftVersion()));
    }

    @PostMapping("/publish")
    public SiteResponse publish(@RequestBody(required = false) PublishSiteRequest request) {
        return toResponse(publishSite.publish(
                TenantContext.requireClinicId(),
                request == null ? null : request.note(),
                currentUser.userId()));
    }

    @PostMapping("/discard")
    public SiteResponse discard() {
        return toResponse(discardDraft.discard(TenantContext.requireClinicId()));
    }

    @GetMapping("/versions")
    public List<SiteVersionResponse> versions() {
        return listVersions.list(TenantContext.requireClinicId()).stream()
                .map(this::toVersionResponse)
                .toList();
    }

    @PostMapping("/versions/{id}/restore")
    public SiteResponse restore(@PathVariable long id) {
        return toResponse(restoreVersion.restore(TenantContext.requireClinicId(), id));
    }

    @PostMapping(path = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<SiteImageUploadResponse> uploadImage(@RequestPart("image") MultipartFile image)
            throws IOException {
        String url = uploadImage.upload(TenantContext.requireClinicId(), image.getBytes());
        return ResponseEntity.status(HttpStatus.CREATED).body(new SiteImageUploadResponse(url));
    }

    private SiteVersionResponse toVersionResponse(SiteVersion version) {
        return new SiteVersionResponse(
                version.id(),
                version.note(),
                version.publishedAt().toString(),
                version.publishedBy());
    }

    private SiteResponse toResponse(SiteSnapshot snapshot) {
        return new SiteResponse(
                snapshot.draft(),
                snapshot.published(),
                snapshot.draftVersion(),
                snapshot.hasUnpublishedChanges(),
                snapshot.publishedAt() == null ? null : snapshot.publishedAt().toString());
    }
}
