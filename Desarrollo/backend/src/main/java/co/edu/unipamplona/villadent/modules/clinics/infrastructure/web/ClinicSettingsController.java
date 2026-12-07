package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.GetClinicSettingsUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ReplaceClinicFaviconUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ReplaceClinicLogoUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.UpdateClinicSettingsUseCase;
import co.edu.unipamplona.villadent.shared.tenancy.TenantContext;
import jakarta.validation.Valid;
import java.io.IOException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** The auxiliary edits the public profile of its own clinic (spec 6.0, 6.3). */
@RestController
@RequestMapping("/api/v1/clinic/settings")
public class ClinicSettingsController {

    private final GetClinicSettingsUseCase getSettings;
    private final UpdateClinicSettingsUseCase updateSettings;
    private final ReplaceClinicLogoUseCase replaceLogo;
    private final ReplaceClinicFaviconUseCase replaceFavicon;
    private final ClinicWebMapper mapper;

    public ClinicSettingsController(
            GetClinicSettingsUseCase getSettings,
            UpdateClinicSettingsUseCase updateSettings,
            ReplaceClinicLogoUseCase replaceLogo,
            ReplaceClinicFaviconUseCase replaceFavicon,
            ClinicWebMapper mapper) {
        this.getSettings = getSettings;
        this.updateSettings = updateSettings;
        this.replaceLogo = replaceLogo;
        this.replaceFavicon = replaceFavicon;
        this.mapper = mapper;
    }

    @GetMapping
    public ClinicSettingsResponse get() {
        return mapper.toSettingsResponse(getSettings.get(TenantContext.requireClinicId()));
    }

    @PutMapping
    public ClinicSettingsResponse update(@Valid @RequestBody UpdateClinicSettingsRequest request) {
        return mapper.toSettingsResponse(updateSettings.update(
                TenantContext.requireClinicId(), mapper.toCommand(request)));
    }

    /** The logo has its own column, so it never goes through the whole settings payload. */
    @PutMapping(path = "/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ClinicLogoResponse replaceLogo(@RequestPart("logo") MultipartFile logo) throws IOException {
        return new ClinicLogoResponse(replaceLogo.replace(TenantContext.requireClinicId(), logo.getBytes()));
    }

    /** Removes the clinic logo, so the site falls back to the packaged mark. */
    @DeleteMapping("/logo")
    public ResponseEntity<Void> removeLogo() {
        replaceLogo.clear(TenantContext.requireClinicId());
        return ResponseEntity.noContent().build();
    }

    /**
     * The favicon is uploaded apart from the logo (other formats, other size limit) and
     * has its own column, so the settings payload never carries it.
     */
    @PutMapping(path = "/favicon", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ClinicFaviconResponse replaceFavicon(@RequestPart("favicon") MultipartFile favicon)
            throws IOException {
        return new ClinicFaviconResponse(
                replaceFavicon.replace(TenantContext.requireClinicId(), favicon.getBytes()));
    }

    /** Removes the tab icon, so the browser falls back to the packaged one. */
    @DeleteMapping("/favicon")
    public ResponseEntity<Void> removeFavicon() {
        replaceFavicon.clear(TenantContext.requireClinicId());
        return ResponseEntity.noContent().build();
    }
}
