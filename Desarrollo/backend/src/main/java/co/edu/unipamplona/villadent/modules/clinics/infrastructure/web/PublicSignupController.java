package co.edu.unipamplona.villadent.modules.clinics.infrastructure.web;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.CheckSlugAvailabilityUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.CheckSlugAvailabilityUseCase.SlugAvailability;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ConfirmClinicSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.ResendClinicSignupUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SignupClinicUseCase;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivers.SignupClinicUseCase.SignupCommand;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public registration of a clinic. The tenant filter leaves these paths without a clinic:
 * the signup happens before one exists.
 */
@RestController
@RequestMapping("/api/v1/public/signup")
public class PublicSignupController {

    private final SignupClinicUseCase signupClinicUseCase;
    private final ConfirmClinicSignupUseCase confirmClinicSignupUseCase;
    private final ResendClinicSignupUseCase resendClinicSignupUseCase;
    private final CheckSlugAvailabilityUseCase checkSlugAvailabilityUseCase;

    public PublicSignupController(
            SignupClinicUseCase signupClinicUseCase,
            ConfirmClinicSignupUseCase confirmClinicSignupUseCase,
            ResendClinicSignupUseCase resendClinicSignupUseCase,
            CheckSlugAvailabilityUseCase checkSlugAvailabilityUseCase) {
        this.signupClinicUseCase = signupClinicUseCase;
        this.confirmClinicSignupUseCase = confirmClinicSignupUseCase;
        this.resendClinicSignupUseCase = resendClinicSignupUseCase;
        this.checkSlugAvailabilityUseCase = checkSlugAvailabilityUseCase;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    public SignupResponse signup(@Valid @RequestBody SignupRequest request) {
        return new SignupResponse(signupClinicUseCase.signup(new SignupCommand(
                request.clinicName(), request.slug(), request.adminName(), request.email(),
                request.password(), request.website())).email());
    }

    /** Public: the confirmation link arrives by mail, so the person has no session yet. */
    @PostMapping("/confirm")
    public ConfirmSignupResponse confirm(@Valid @RequestBody ConfirmSignupRequest request) {
        return new ConfirmSignupResponse(confirmClinicSignupUseCase.confirm(request.token()));
    }

    /** It always answers 202, whether the address has a pending signup or not. */
    @PostMapping("/resend")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void resend(@Valid @RequestBody ResendSignupRequest request) {
        resendClinicSignupUseCase.resend(request.email());
    }

    @GetMapping("/slug-availability")
    public SlugAvailabilityResponse slugAvailability(@RequestParam String slug) {
        SlugAvailability availability = checkSlugAvailabilityUseCase.check(slug);
        return new SlugAvailabilityResponse(availability.available(), availability.reason());
    }

    public record SignupRequest(
            String clinicName,
            String slug,
            String adminName,
            String email,
            String password,
            String website) {
    }

    public record SignupResponse(String email) {
    }

    public record ConfirmSignupRequest(String token) {
    }

    public record ConfirmSignupResponse(String slug) {
    }

    public record ResendSignupRequest(String email) {
    }

    public record SlugAvailabilityResponse(boolean available, String reason) {
    }
}
