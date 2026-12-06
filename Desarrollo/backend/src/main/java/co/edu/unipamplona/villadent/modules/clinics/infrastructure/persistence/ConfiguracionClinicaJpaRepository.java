package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ConfiguracionClinicaJpaRepository extends JpaRepository<ConfiguracionClinicaJpaEntity, Long> {

    /**
     * Updates one column only: the rest of the configuration survives the logo upload.
     *
     * @return the number of rows updated; zero means the clinic has no configuration row
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update ConfiguracionClinicaJpaEntity configuration set configuration.logoUrl = :logoUrl "
            + "where configuration.clinicId = :clinicId")
    int updateLogoUrl(@Param("clinicId") Long clinicId, @Param("logoUrl") String logoUrl);

    /**
     * Updates the favicon column only: it is uploaded apart from the logo and is not
     * part of the settings payload.
     *
     * @return the number of rows updated; zero means the clinic has no configuration row
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update ConfiguracionClinicaJpaEntity configuration set configuration.faviconUrl = :faviconUrl "
            + "where configuration.clinicId = :clinicId")
    int updateFaviconUrl(@Param("clinicId") Long clinicId, @Param("faviconUrl") String faviconUrl);
}
