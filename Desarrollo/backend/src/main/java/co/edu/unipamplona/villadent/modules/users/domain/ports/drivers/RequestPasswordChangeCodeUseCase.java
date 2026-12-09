package co.edu.unipamplona.villadent.modules.users.domain.ports.drivers;

/**
 * First step of the email-code flow: with the session open and the current password,
 * issue a six-digit code and mail it to the account.
 */
public interface RequestPasswordChangeCodeUseCase {

    /**
     * @throws co.edu.unipamplona.villadent.modules.users.domain.error.InvalidCurrentPasswordException
     *     when the current password does not match
     * @throws co.edu.unipamplona.villadent.modules.users.domain.error.PasswordChangeCodeRateLimitedException
     *     when the account already requested five codes in the last hour
     */
    void request(Long clinicId, Long userId, String currentPassword);
}
