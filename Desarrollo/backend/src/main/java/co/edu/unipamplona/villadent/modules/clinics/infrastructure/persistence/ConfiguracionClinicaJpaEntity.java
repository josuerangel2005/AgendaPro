package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalTime;

@Entity
@Table(name = "configuracion_clinica")
public class ConfiguracionClinicaJpaEntity {

    @Id
    @Column(name = "id_clinica")
    private Long clinicId;

    @Column(name = "logo_url", length = 500)
    private String logoUrl;

    @Column(name = "favicon_url", length = 500)
    private String faviconUrl;

    @Column(name = "color_primario", length = 7)
    private String primaryColor;

    @Column(name = "color_acento", length = 7)
    private String accentColor;

    @Column(name = "descripcion_sitio", length = 300)
    private String siteDescription;

    @Column(name = "politica_privacidad")
    private String privacyPolicy;

    @Column(name = "recordatorio_dia_antes", nullable = false)
    private LocalTime reminderDayBefore;

    @Column(name = "recordatorio_mismo_dia", nullable = false)
    private LocalTime reminderSameDay;

    public Long getClinicId() {
        return clinicId;
    }

    public void setClinicId(Long clinicId) {
        this.clinicId = clinicId;
    }

    public String getLogoUrl() {
        return logoUrl;
    }

    public void setLogoUrl(String logoUrl) {
        this.logoUrl = logoUrl;
    }

    public String getFaviconUrl() {
        return faviconUrl;
    }

    public void setFaviconUrl(String faviconUrl) {
        this.faviconUrl = faviconUrl;
    }

    public String getPrimaryColor() {
        return primaryColor;
    }

    public void setPrimaryColor(String primaryColor) {
        this.primaryColor = primaryColor;
    }

    public String getAccentColor() {
        return accentColor;
    }

    public void setAccentColor(String accentColor) {
        this.accentColor = accentColor;
    }

    public String getSiteDescription() {
        return siteDescription;
    }

    public void setSiteDescription(String siteDescription) {
        this.siteDescription = siteDescription;
    }

    public String getPrivacyPolicy() {
        return privacyPolicy;
    }

    public void setPrivacyPolicy(String privacyPolicy) {
        this.privacyPolicy = privacyPolicy;
    }

    public LocalTime getReminderDayBefore() {
        return reminderDayBefore;
    }

    public void setReminderDayBefore(LocalTime reminderDayBefore) {
        this.reminderDayBefore = reminderDayBefore;
    }

    public LocalTime getReminderSameDay() {
        return reminderSameDay;
    }

    public void setReminderSameDay(LocalTime reminderSameDay) {
        this.reminderSameDay = reminderSameDay;
    }
}
