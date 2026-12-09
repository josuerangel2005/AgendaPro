package co.edu.unipamplona.villadent.shared.tenancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import co.edu.unipamplona.villadent.TestcontainersConfiguration;
import co.edu.unipamplona.villadent.modules.users.domain.model.Role;
import co.edu.unipamplona.villadent.modules.users.domain.model.User;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.PasswordHasher;
import co.edu.unipamplona.villadent.modules.users.domain.ports.drivens.UserRepository;
import co.edu.unipamplona.villadent.support.TenantTestSupport;
import co.edu.unipamplona.villadent.support.VerificationTestConfiguration;
import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.RequestBuilder;

@Import({TestcontainersConfiguration.class, VerificationTestConfiguration.class})
@SpringBootTest(properties = {"app.bootstrap-admin.enabled=false",
        "app.verification.max-codes-per-ip-per-hour=2"})
@AutoConfigureMockMvc
class TenantProbeIntegrationTest {

    private static final String SLUG = "X-Clinic-Slug";
    private static final String A = "villadent";
    private static final String B = TenantTestSupport.CLINIC_B_SLUG;
    private static final String PASSWORD = "clave-segura";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PasswordHasher hasher;
    @Autowired JwtEncoder jwtEncoder;
    @Autowired UserRepository users;

    long clinicB;
    String tokenA;
    String emailA;
    long userB;
    String emailB;
    long dentistB;
    long procedureB;
    long patientB;
    long appointmentB;

    @BeforeEach
    void setUp() throws Exception {
        clinicB = TenantTestSupport.createClinic(db, B, "Clínica B", true);
        String emailA = TenantTestSupport.uniqueEmail("aux-a");
        this.emailA = emailA;
        TenantTestSupport.createUser(db, 1L, "Admin A", emailA, hasher.hash(PASSWORD), "ADMIN");
        tokenA = TenantTestSupport.login(mvc, A, emailA, PASSWORD);
        emailB = TenantTestSupport.uniqueEmail("aux-b");
        userB = TenantTestSupport.createUser(db, clinicB, "Aux B", emailB, hasher.hash(PASSWORD), "AUXILIAR");
        dentistB = TenantTestSupport.createDentist(db, clinicB, "Dentista B " + UUID.randomUUID());
        TenantTestSupport.createDentistSchedule(db, clinicB, dentistB);
        procedureB = TenantTestSupport.createProcedure(db, clinicB, "Proc B " + UUID.randomUUID(), 30);
        TenantTestSupport.linkProcedure(db, clinicB, procedureB, dentistB);
        patientB = TenantTestSupport.createPatient(db, clinicB, "Paciente B", TenantTestSupport.uniquePhone());
        appointmentB = TenantTestSupport.createAppointment(db, clinicB, patientB, dentistB, procedureB,
                workingDay(), LocalTime.of(9, 0), "B" + (System.nanoTime() % 1_000_000), "PENDIENTE");
    }

    static LocalDate workingDay() {
        LocalDate d = LocalDate.now().plusDays(7);
        while (d.getDayOfWeek() == DayOfWeek.SATURDAY || d.getDayOfWeek() == DayOfWeek.SUNDAY) {
            d = d.plusDays(1);
        }
        return d;
    }

    MvcResult run(String label, RequestBuilder request) throws Exception {
        MvcResult r = mvc.perform(request).andReturn();
        System.out.println("PROBE " + label + " -> " + r.getResponse().getStatus() + " "
                + r.getResponse().getContentAsString().replace('\n', ' '));
        return r;
    }

    String bearerA() {
        return TenantTestSupport.bearer(tokenA);
    }

    @Test
    @DisplayName("CP-RF14-03 probe: staff list of clinic A never shows clinic B users")
    void staffListIsScoped() throws Exception {
        String s = run("GET /staff", get("/api/v1/staff").header(HttpHeaders.AUTHORIZATION, bearerA()))
                .getResponse().getContentAsString();
        assertThat(s).doesNotContain(emailB);
    }

    @Test
    @DisplayName("CP-RF14-03 probe: users list of clinic A never shows clinic B users")
    void usersListIsScoped() throws Exception {
        String s = run("GET /users", get("/api/v1/users").header(HttpHeaders.AUTHORIZATION, bearerA()))
                .getResponse().getContentAsString();
        assertThat(s).doesNotContain(emailB);
    }

    @Test
    @DisplayName("CP-RF14-04 probe: clinic A cannot deactivate a clinic B user (404, row unchanged)")
    void cannotDeactivateOtherClinicUser() throws Exception {
        int a = run("PATCH /users/{B}/desactivar", patch("/api/v1/users/{id}/desactivar", userB)
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        int b = run("PATCH /staff/{B}/desactivar", patch("/api/v1/staff/{id}/desactivar", userB)
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        Boolean active = db.queryForObject("SELECT activo FROM usuarios WHERE id_usuario = ?", Boolean.class, userB);
        assertThat(active).isTrue();
        assertThat(a).isEqualTo(404);
        assertThat(b).isEqualTo(404);
    }

    @Test
    @DisplayName("CP-RF14-04 probe: clinic A cannot edit a clinic B staff member")
    void cannotEditOtherClinicStaff() throws Exception {
        int s = run("PUT /staff/{B}", org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .put("/api/v1/staff/{id}", userB).header(HttpHeaders.AUTHORIZATION, bearerA())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Hacked\",\"email\":\"hacked-" + UUID.randomUUID() + "@example.test\"}"))
                .getResponse().getStatus();
        String name = db.queryForObject("SELECT nombre FROM usuarios WHERE id_usuario = ?", String.class, userB);
        assertThat(name).isEqualTo("Aux B");
        assertThat(s).isEqualTo(404);
    }

    @Test
    @DisplayName("CP-RF14-04 probe: dentists, procedures, patients and schedules of clinic B are invisible to A")
    void catalogsAreScoped() throws Exception {
        String d = run("GET /dentists", get("/api/v1/dentists").header(HttpHeaders.AUTHORIZATION, bearerA()))
                .getResponse().getContentAsString();
        String p = run("GET /procedures", get("/api/v1/procedures").header(HttpHeaders.AUTHORIZATION, bearerA()))
                .getResponse().getContentAsString();
        String pa = run("GET /patients", get("/api/v1/patients").header(HttpHeaders.AUTHORIZATION, bearerA()))
                .getResponse().getContentAsString();
        int sch = run("GET /dentists/{B}/schedules", get("/api/v1/dentists/{id}/schedules", dentistB)
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        int dd = run("PATCH /dentists/{B}/desactivar", patch("/api/v1/dentists/{id}/desactivar", dentistB)
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        int pd = run("PATCH /procedures/{B}/desactivar", patch("/api/v1/procedures/{id}/desactivar", procedureB)
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        int pad = run("PATCH /patients/{B}/desactivar", patch("/api/v1/patients/{id}/desactivar", patientB)
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        assertThat(d).doesNotContain("\"id\":" + dentistB + ",");
        assertThat(p).doesNotContain("\"id\":" + procedureB + ",");
        assertThat(pa).doesNotContain("\"id\":" + patientB + ",");
        assertThat(sch).isEqualTo(404);
        assertThat(dd).isEqualTo(404);
        assertThat(pd).isEqualTo(404);
        assertThat(pad).isEqualTo(404);
    }

    @Test
    @DisplayName("CP-RF14-04 probe: reports and report history of clinic B are invisible to A")
    void reportsAreScoped() throws Exception {
        long reportB = db.queryForObject("""
                INSERT INTO reportes_generados (desde, hasta, id_odontologo, id_usuario, generado_en,
                                                cloudinary_public_id, id_clinica)
                VALUES (?, ?, ?, ?, now(), 'probe', ?) RETURNING id
                """, Long.class, workingDay(), workingDay(), dentistB, userB, clinicB);
        String h = run("GET /reports/history", get("/api/v1/reports/history")
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getContentAsString();
        int pdf = run("GET /reports/history/{B}/pdf", get("/api/v1/reports/history/{id}/pdf", reportB)
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        String rep = run("GET /reports?dentistId=B", get("/api/v1/reports")
                .param("from", workingDay().toString()).param("to", workingDay().toString())
                .param("dentistId", String.valueOf(dentistB))
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getContentAsString();
        assertThat(h).doesNotContain("\"id\":" + reportB + ",");
        assertThat(pdf).isEqualTo(404);
        assertThat(rep).doesNotContain("Paciente B");
    }

    @Test
    @DisplayName("CP-RF14-04 probe: reschedule of a clinic B appointment by clinic A is 404")
    void rescheduleOtherClinicAppointment() throws Exception {
        int s = run("PATCH /appointments/{B}/reschedule", patch("/api/v1/appointments/{id}/reschedule", appointmentB)
                .header(HttpHeaders.AUTHORIZATION, bearerA()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"date\":\"" + workingDay() + "\",\"time\":\"10:00\"}")).getResponse().getStatus();
        assertThat(s).isEqualTo(404);
    }

    @Test
    @DisplayName("CP-RF14-05 probe: clinic A JWT on clinic B's Host is rejected with 403")
    void clinicAJwtOnClinicBHost() throws Exception {
        int s = run("GET /appointments Host=B", get("/api/v1/appointments").param("date", workingDay().toString())
                .header(HttpHeaders.HOST, B + ".agendapro.co")
                .header(HttpHeaders.AUTHORIZATION, bearerA())).getResponse().getStatus();
        assertThat(s).isEqualTo(403);
    }

    String mintLegacyToken(String role, Long clinicId, long userId) {
        JwtClaimsSet.Builder c = JwtClaimsSet.builder().issuer("agendapro").subject("probe@example.test")
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(600))
                .claim("role", role).claim("name", "Probe").claim("userId", userId);
        if (clinicId != null) {
            c.claim("clinicId", clinicId);
        }
        return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), c.build()))
                .getTokenValue();
    }

    @Test
    @DisplayName("CP-RF14-05 probe: a staff JWT without clinicId is rejected with 401")
    void staffJwtWithoutClinicIsRejected() throws Exception {
        int s = run("GET /appointments no-clinicId", get("/api/v1/appointments").param("date", workingDay().toString())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + mintLegacyToken("AUXILIAR", null, userB))).getResponse().getStatus();
        assertThat(s).isEqualTo(401);
    }

    @Test
    @DisplayName("CP-RF14-13 probe: a PLATAFORMA JWT cannot use clinic staff endpoints, even with a slug")
    void platformTokenOnClinicEndpoints() throws Exception {
        User platform = users.save(User.create("Platform administrator",
                TenantTestSupport.uniqueEmail("platform"), hasher.hash(PASSWORD), Role.PLATAFORMA));
        String t = "Bearer " + mintLegacyToken("PLATAFORMA", null, platform.id());
        int s1 = run("PLATAFORMA GET /appointments slug=B", get("/api/v1/appointments")
                .param("date", workingDay().toString()).header(SLUG, B)
                .header(HttpHeaders.AUTHORIZATION, t)).getResponse().getStatus();
        int s2 = run("PLATAFORMA GET /staff", get("/api/v1/staff").header(HttpHeaders.AUTHORIZATION, t))
                .getResponse().getStatus();
        int s3 = run("PLATAFORMA GET /platform/clinics", get("/api/v1/platform/clinics")
                .header(HttpHeaders.AUTHORIZATION, t)).getResponse().getStatus();
        assertThat(s1).isEqualTo(403);
        assertThat(s2).isEqualTo(403);
        assertThat(s3).isEqualTo(200);
    }

    @Test
    @DisplayName("CP-RF14-06 probe: public dentists, procedures and availability with slug B only see clinic B")
    void publicCatalogsWithSlugB() throws Exception {
        long dentistA = TenantTestSupport.createDentist(db, 1L, "Dentista A " + UUID.randomUUID());
        TenantTestSupport.createDentistSchedule(db, 1L, dentistA);
        long procA = TenantTestSupport.createProcedure(db, 1L, "Proc A " + UUID.randomUUID(), 30);
        TenantTestSupport.linkProcedure(db, 1L, procA, dentistA);
        String d = run("public dentists B", get("/api/v1/public/dentists").header(SLUG, B))
                .getResponse().getContentAsString();
        String p = run("public procedures B", get("/api/v1/public/procedures").header(SLUG, B))
                .getResponse().getContentAsString();
        int av = run("public availability B with dentist A", get("/api/v1/public/availability").header(SLUG, B)
                .param("dentistId", String.valueOf(dentistA)).param("procedureId", String.valueOf(procA))
                .param("date", workingDay().toString())).getResponse().getStatus();
        int avB = run("public availability B with dentist B", get("/api/v1/public/availability").header(SLUG, B)
                .param("dentistId", String.valueOf(dentistB)).param("procedureId", String.valueOf(procedureB))
                .param("date", workingDay().toString())).getResponse().getStatus();
        assertThat(d).contains("Dentista B").doesNotContain("Dentista A");
        assertThat(p).contains("Proc B").doesNotContain("Proc A");
        assertThat(av).isIn(404, 400, 422);
        assertThat(avB).isEqualTo(200);
    }

    @Test
    @DisplayName("CP-RF14-06 probe: booking with slug B cannot use clinic A's dentist")
    void bookingWithSlugBAndDentistA() throws Exception {
        long dentistA = TenantTestSupport.createDentist(db, 1L, "Dentista A " + UUID.randomUUID());
        TenantTestSupport.createDentistSchedule(db, 1L, dentistA);
        long procA = TenantTestSupport.createProcedure(db, 1L, "Proc A " + UUID.randomUUID(), 30);
        TenantTestSupport.linkProcedure(db, 1L, procA, dentistA);
        String phone = TenantTestSupport.uniquePhone();
        String vt = TenantTestSupport.verificationToken(mvc, db, B, phone);
        int s = run("book slug B dentist A", post("/api/v1/public/appointments").header(SLUG, B)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"patientName":"Paciente Prueba","patientPhone":"%s","dentistId":%d,"procedureId":%d,
                         "date":"%s","time":"09:00","verificationToken":"%s","dataConsent":true}
                        """.formatted(phone, dentistA, procA, workingDay(), vt))).getResponse().getStatus();
        Integer rows = db.queryForObject("SELECT count(*) FROM citas WHERE id_odontologo = ?", Integer.class, dentistA);
        assertThat(rows).isZero();
        assertThat(s).isIn(404, 409, 422, 400);
    }

    @Test
    @DisplayName("CP-RF14-06 probe: a clinic A verification token cannot book in clinic B")
    void verificationTokenIsClinicScoped() throws Exception {
        String phone = TenantTestSupport.uniquePhone();
        String vtA = TenantTestSupport.verificationToken(mvc, db, A, phone);
        int s = run("book slug B with token of A", post("/api/v1/public/appointments").header(SLUG, B)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"patientName":"Paciente Prueba","patientPhone":"%s","dentistId":%d,"procedureId":%d,
                         "date":"%s","time":"10:00","verificationToken":"%s","dataConsent":true}
                        """.formatted(phone, dentistB, procedureB, workingDay(), vtA))).getResponse().getStatus();
        assertThat(s).isNotEqualTo(201);
    }

    static String sha256(String raw) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(raw.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    @DisplayName("CP-RF14-04 probe: the manage link of a clinic B appointment resolves clinic B from the row")
    void manageLinkResolvesClinicFromRow() throws Exception {
        String raw = "probe-" + UUID.randomUUID();
        db.update("UPDATE citas SET token_gestion_hash = ? WHERE id_cita = ?", sha256(raw), appointmentB);
        int s = run("GET manage/{B token}", get("/api/v1/public/appointments/manage/{t}", raw))
                .getResponse().getStatus();
        int c = run("POST manage/{B token}/cancel", post("/api/v1/public/appointments/manage/{t}/cancel", raw))
                .getResponse().getStatus();
        String estado = db.queryForObject("SELECT estado FROM citas WHERE id_cita = ?", String.class, appointmentB);
        assertThat(s).isEqualTo(200);
        assertThat(c).isEqualTo(200);
        assertThat(estado).isEqualTo("CANCELADA");
    }

    @Test
    @DisplayName("CP-RF14-05 probe: the same email logs into each clinic with that clinic's claim")
    void sameEmailInTwoClinics() throws Exception {
        String email = TenantTestSupport.uniqueEmail("dual");
        TenantTestSupport.createUser(db, 1L, "Dual A", email, hasher.hash("clave-a"), "AUXILIAR");
        TenantTestSupport.createUser(db, clinicB, "Dual B", email, hasher.hash("clave-b"), "AUXILIAR");
        String ta = TenantTestSupport.login(mvc, A, email, "clave-a");
        String tb = TenantTestSupport.login(mvc, B, email, "clave-b");
        int cross = run("login A with B's password", post("/api/v1/auth/login").header(SLUG, A)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"clave-b\"}")).getResponse().getStatus();
        long third = TenantTestSupport.createClinic(db, "clinica-c", "Clínica C", true);
        int other = run("login C with dual email", post("/api/v1/auth/login").header(SLUG, "clinica-c")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"clave-a\"}")).getResponse().getStatus();
        int onlyB = run("login A with B-only email", post("/api/v1/auth/login").header(SLUG, A)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + emailB + "\",\"password\":\"" + PASSWORD + "\"}")).getResponse().getStatus();
        assertThat(claim(ta)).isEqualTo(1);
        assertThat(claim(tb)).isEqualTo((int) clinicB);
        assertThat(cross).isEqualTo(401);
        assertThat(onlyB).isEqualTo(401);
        assertThat(other).isEqualTo(401);
        assertThat(third).isPositive();
    }

    static int claim(String jwt) {
        String payload = new String(java.util.Base64.getUrlDecoder().decode(jwt.split("\\.")[1]), StandardCharsets.UTF_8);
        return ((Number) JsonPath.read(payload, "$.clinicId")).intValue();
    }

    @Test
    @DisplayName("CP-RF14-05 probe: clinic A may register an email that exists only in clinic B")
    void registerEmailUsedInOtherClinic() throws Exception {
        int s = run("POST /users email of B", post("/api/v1/users").header(HttpHeaders.AUTHORIZATION, bearerA())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Nuevo\",\"email\":\"" + emailB + "\",\"password\":\"clave-segura-1\",\"role\":\"AUXILIAR\"}"))
                .getResponse().getStatus();
        assertThat(s).isEqualTo(201);
    }

    @Test
    @DisplayName("CP-RF14-06 probe: the per-IP verification limit stays global across clinics")
    void ipLimitIsGlobal() throws Exception {
        String ip = "10.250.%d.%d".formatted(System.nanoTime() % 200, System.nanoTime() % 199);
        int[] st = new int[3];
        String[] slugs = {A, A, B};
        for (int i = 0; i < 3; i++) {
            final int k = i;
            st[i] = run("verification ip " + i, post("/api/v1/public/phone-verifications").header(SLUG, slugs[i])
                    .with(r -> { r.setRemoteAddr(ip); return r; })
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"phone\":\"" + TenantTestSupport.uniquePhone() + "\"}")).getResponse().getStatus();
            assertThat(k).isGreaterThanOrEqualTo(0);
        }
        assertThat(st[0]).isEqualTo(201);
        assertThat(st[1]).isEqualTo(201);
        assertThat(st[2]).isNotEqualTo(201);
    }

    @Test
    @DisplayName("CP-RF14-06 probe control: the per-IP limit applies within one clinic")
    void ipLimitWithinOneClinic() throws Exception {
        String ip = "10.251.%d.%d".formatted(System.nanoTime() % 200, System.nanoTime() % 199);
        int last = 0;
        for (int i = 0; i < 3; i++) {
            last = run("verification same-clinic ip " + i, post("/api/v1/public/phone-verifications").header(SLUG, A)
                    .with(r -> { r.setRemoteAddr(ip); return r; })
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"phone\":\"" + TenantTestSupport.uniquePhone() + "\"}")).getResponse().getStatus();
        }
        assertThat(last).isNotEqualTo(201);
    }

    @Test
    @DisplayName("CP-RF14-03 probe: clinic B staff only lists clinic B appointments and staff")
    void clinicBStaffIsScoped() throws Exception {
        long dentistA = TenantTestSupport.createDentist(db, 1L, "Dentista A " + UUID.randomUUID());
        TenantTestSupport.createDentistSchedule(db, 1L, dentistA);
        long procedureA = TenantTestSupport.createProcedure(db, 1L, "Proc A " + UUID.randomUUID(), 30);
        TenantTestSupport.linkProcedure(db, 1L, procedureA, dentistA);
        long patientA = TenantTestSupport.createPatient(db, 1L, "Paciente A", TenantTestSupport.uniquePhone());
        long appointmentA = TenantTestSupport.createAppointment(db, 1L, patientA, dentistA, procedureA,
                workingDay(), LocalTime.of(10, 0), "A" + (System.nanoTime() % 1_000_000), "PENDIENTE");

        String tokenB = TenantTestSupport.login(mvc, B, emailB, PASSWORD);
        String appts = run("B GET /appointments", get("/api/v1/appointments")
                .param("date", workingDay().toString())
                .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(tokenB)))
                .getResponse().getContentAsString();
        String staff = run("B GET /staff", get("/api/v1/staff")
                .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(tokenB)))
                .getResponse().getContentAsString();

        java.util.List<Number> ids = JsonPath.read(appts, "$[*].id");
        assertThat(ids.stream().map(Number::longValue).toList())
                .contains(appointmentB)
                .doesNotContain(appointmentA);
        assertThat(staff).contains(emailB).doesNotContain(emailA);
    }

    @Test
    @DisplayName("CP-RF14-05 probe: an ODONTOLOGO of clinic A reads their own profile, never clinic B's")
    void dentistProfileIsOwnClinic() throws Exception {
        String emailDentistA = TenantTestSupport.uniqueEmail("odo-a");
        long userDentistA = TenantTestSupport.createUser(
                db, 1L, "Odontologo A", emailDentistA, hasher.hash(PASSWORD), "ODONTOLOGO");
        long dentistA = db.queryForObject("""
                INSERT INTO odontologos (nombre, especialidad, id_usuario, id_clinica)
                VALUES (?, ?, ?, ?) RETURNING id_odontologo
                """, Long.class, "Odontologo A", "Odontología general", userDentistA, 1L);
        String token = TenantTestSupport.login(mvc, A, emailDentistA, PASSWORD);

        String profile = run("GET /dentists/me/profile", get("/api/v1/dentists/me/profile")
                .header(HttpHeaders.AUTHORIZATION, TenantTestSupport.bearer(token)))
                .getResponse().getContentAsString();
        assertThat(profile).contains("\"id\":" + dentistA);
        assertThat(profile).doesNotContain("\"id\":" + dentistB);
    }

}
