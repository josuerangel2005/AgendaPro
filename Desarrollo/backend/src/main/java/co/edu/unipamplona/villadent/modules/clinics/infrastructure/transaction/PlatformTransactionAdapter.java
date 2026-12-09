package co.edu.unipamplona.villadent.modules.clinics.infrastructure.transaction;

import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.PlatformTransaction;
import java.util.function.Supplier;
import org.springframework.transaction.support.TransactionTemplate;

/** {@link PlatformTransaction} over the platform-pool {@link TransactionTemplate}. */
public class PlatformTransactionAdapter implements PlatformTransaction {

    private final TransactionTemplate transactions;

    public PlatformTransactionAdapter(TransactionTemplate transactions) {
        this.transactions = transactions;
    }

    @Override
    public <T> T execute(Supplier<T> action) {
        return transactions.execute(status -> action.get());
    }
}
