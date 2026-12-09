package co.edu.unipamplona.villadent.modules.clinics.infrastructure.persistence;

import co.edu.unipamplona.villadent.modules.clinics.domain.model.Clinic;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicBranding;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicDaySchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSchedule;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicSettings;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ClinicShift;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.EmailCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.ReminderTimes;
import co.edu.unipamplona.villadent.modules.clinics.domain.model.WhatsAppCredentials;
import co.edu.unipamplona.villadent.modules.clinics.domain.ports.drivens.ClinicRepository;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import co.edu.unipamplona.villadent.modules.clinics.domain.error.ClinicNotFoundException;
import co.edu.unipamplona.villadent.shared.error.NotFoundException;
import org.springframework.stereotype.Repository;

@Repository
public class ClinicPersistenceAdapter implements ClinicRepository {

    private final ClinicaJpaRepository clinics;
    private final ConfiguracionClinicaJpaRepository configurations;
    private final HorarioClinicaJpaRepository schedules;
    private final CredencialesWhatsappJpaRepository credentials;
    private final CredencialesCorreoJpaRepository emailCredentials;
    private final ClinicPersistenceMapper mapper;

    public ClinicPersistenceAdapter(
            ClinicaJpaRepository clinics,
            ConfiguracionClinicaJpaRepository configurations,
            HorarioClinicaJpaRepository schedules,
            CredencialesWhatsappJpaRepository credentials,
            CredencialesCorreoJpaRepository emailCredentials,
            ClinicPersistenceMapper mapper) {
        this.clinics = clinics;
        this.configurations = configurations;
        this.schedules = schedules;
        this.credentials = credentials;
        this.emailCredentials = emailCredentials;
        this.mapper = mapper;
    }

    @Override
    public Optional<Clinic> findBySlug(String slug) {
        return clinics.findBySlugAndDeletedAtIsNull(slug).map(mapper::toDomain);
    }

    @Override
    public Optional<Clinic> findByDomain(String domain) {
        return clinics.findByVerifiedDomain(domain).map(mapper::toDomain);
    }

    @Override
    public List<String> findVerifiedDomains() {
        return clinics.findVerifiedDomains();
    }

    @Override
    public boolean isRegisteredDomain(String domain) {
        return clinics.domainExists(domain);
    }

    @Override
    public Optional<Clinic> findById(Long id) {
        return clinics.findByIdAndDeletedAtIsNull(id).map(mapper::toDomain);
    }

    @Override
    public void lockForUpdate(Long clinicId) {
        clinics.findWithLockByIdAndDeletedAtIsNull(clinicId);
    }

    @Override
    public List<Clinic> findAllActive() {
        return clinics.findByActiveTrueOrderByIdAsc().stream()
                .map(mapper::toDomain)
                .toList();
    }

    @Override
    public ClinicSchedule findSchedule(Long clinicId) {
        List<HorarioClinicaJpaEntity> rows =
                schedules.findByClinicIdOrderByDayOfWeekAscStartAsc(clinicId);
        return mapper.toSchedule(rows);
    }

    @Override
    public ClinicBranding findBranding(Long clinicId) {
        return configurations.findById(clinicId)
                .map(mapper::toBranding)
                .orElseGet(ClinicBranding::empty);
    }

    @Override
    public String findPrivacyPolicy(Long clinicId) {
        return configurations.findById(clinicId)
                .map(ConfiguracionClinicaJpaEntity::getPrivacyPolicy)
                .orElse(null);
    }

    @Override
    public ReminderTimes findReminderTimes(Long clinicId) {
        return configurations.findById(clinicId)
                .map(configuration -> new ReminderTimes(
                        configuration.getReminderDayBefore(),
                        configuration.getReminderSameDay()))
                .orElseGet(ReminderTimes::defaults);
    }

    @Override
    public Optional<String> findPrimaryDomain(Long clinicId) {
        return clinics.findPrimaryVerifiedDomain(clinicId);
    }

    @Override
    public Optional<WhatsAppCredentials> findWhatsAppCredentials(Long clinicId) {
        return credentials.findById(clinicId).map(mapper::toCredentials);
    }

    @Override
    public Optional<EmailCredentials> findEmailCredentials(Long clinicId) {
        return emailCredentials.findById(clinicId).map(mapper::toEmailCredentials);
    }

    @Override
    public void saveSettings(Long clinicId, ClinicSettings settings) {
        ClinicaJpaEntity clinic = clinics.findById(clinicId)
                .orElseThrow(() -> new NotFoundException("No se encontró la clínica."));
        clinic.setName(settings.name());
        clinic.setShortName(settings.shortName());
        clinic.setAddress(settings.address());
        clinic.setPhone(settings.phone());
        clinic.setWhatsapp(settings.whatsapp());
        clinic.setTimeZone(settings.timeZone());
        clinic.setCountryCode(settings.countryCode());
        clinics.save(clinic);

        ConfiguracionClinicaJpaEntity configuration = configurations.findById(clinicId)
                .orElseGet(() -> {
                    ConfiguracionClinicaJpaEntity fresh = new ConfiguracionClinicaJpaEntity();
                    fresh.setClinicId(clinicId);
                    return fresh;
                });
        configuration.setLogoUrl(settings.branding().logoUrl());
        configuration.setFaviconUrl(settings.branding().faviconUrl());
        configuration.setPrimaryColor(settings.branding().primaryColor());
        configuration.setAccentColor(settings.branding().accentColor());
        configuration.setSiteDescription(settings.branding().siteDescription());
        configuration.setPrivacyPolicy(settings.privacyPolicy());
        configuration.setReminderDayBefore(settings.reminderTimes().dayBefore());
        configuration.setReminderSameDay(settings.reminderTimes().sameDay());
        configurations.save(configuration);

        // The schedule is replaced without deleting rows: the previous shifts are
        // deactivated and the new ones inserted, so no appointment is touched.
        List<HorarioClinicaJpaEntity> previous =
                schedules.findByClinicIdOrderByDayOfWeekAscStartAsc(clinicId);
        previous.forEach(row -> row.setActive(false));
        schedules.saveAll(previous);
        List<HorarioClinicaJpaEntity> current = new ArrayList<>();
        for (ClinicDaySchedule day : settings.schedule().days()) {
            for (ClinicShift shift : day.shifts()) {
                HorarioClinicaJpaEntity row = new HorarioClinicaJpaEntity();
                row.setClinicId(clinicId);
                row.setDayOfWeek(day.dayOfWeek());
                row.setShiftName(shift.name());
                row.setStart(shift.start());
                row.setEnd(shift.end());
                row.setActive(true);
                current.add(row);
            }
        }
        schedules.saveAll(current);
    }

    @Override
    public void saveLogoUrl(Long clinicId, String logoUrl) {
        // One column only: the schedule, the reminder times and the privacy policy are
        // not part of this statement.
        if (configurations.updateLogoUrl(clinicId, logoUrl) == 0) {
            throw new ClinicNotFoundException();
        }
    }

    @Override
    public void saveFaviconUrl(Long clinicId, String faviconUrl) {
        // One column only: the logo, the colours, the schedule, the reminder times and
        // the privacy policy are not part of this statement either.
        if (configurations.updateFaviconUrl(clinicId, faviconUrl) == 0) {
            throw new ClinicNotFoundException();
        }
    }

    @Override
    public void saveWhatsAppCredentials(Long clinicId, WhatsAppCredentials whatsapp) {
        CredencialesWhatsappJpaEntity entity = credentials.findById(clinicId)
                .orElseGet(CredencialesWhatsappJpaEntity::new);
        entity.setClinicId(clinicId);
        mapper.updateCredentials(whatsapp, entity);
        credentials.save(entity);
    }

    @Override
    public void saveEmailCredentials(Long clinicId, EmailCredentials email) {
        CredencialesCorreoJpaEntity entity = emailCredentials.findById(clinicId)
                .orElseGet(CredencialesCorreoJpaEntity::new);
        entity.setClinicId(clinicId);
        mapper.updateEmailCredentials(email, entity);
        emailCredentials.save(entity);
    }
}
