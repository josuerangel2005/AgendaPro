package co.edu.unipamplona.villadent.modules.users.domain.ports.drivens;

import co.edu.unipamplona.villadent.modules.users.domain.model.User;

/** Delivers the six-digit code that lets the account change its own password. */
public interface PasswordChangeCodeSender {

    void sendCode(User user, String rawCode);
}
