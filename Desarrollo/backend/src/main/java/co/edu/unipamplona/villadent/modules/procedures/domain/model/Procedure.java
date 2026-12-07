package co.edu.unipamplona.villadent.modules.procedures.domain.model;

import co.edu.unipamplona.villadent.modules.procedures.domain.error.InvalidProcedureDataException;
import java.util.LinkedHashSet;
import java.util.List;

public final class Procedure {

    /** Shortest and longest duration the auxiliary can write, in minutes (CP-RF12-02). */
    public static final int MIN_DURATION_MINUTES = 5;
    public static final int MAX_DURATION_MINUTES = 480;
    public static final String INVALID_DURATION_MESSAGE =
            "La duración del procedimiento debe estar entre 5 y 480 minutos.";
    public static final String REQUIRED_PRICE_MESSAGE = "El precio del procedimiento es obligatorio.";
    public static final String INVALID_PRICE_MESSAGE =
            "El precio del procedimiento debe ser un número entero mayor o igual a 0.";

    private final Long id;
    private final String name;
    private final int durationMinutes;
    private final int priceCop;
    private final boolean active;
    private final List<Long> dentistIds;

    public Procedure(Long id, String name, int durationMinutes, int priceCop, boolean active) {
        this(id, name, durationMinutes, priceCop, active, List.of());
    }

    public Procedure(
            Long id,
            String name,
            int durationMinutes,
            int priceCop,
            boolean active,
            List<Long> dentistIds) {
        if (name == null || name.isBlank()) {
            throw new InvalidProcedureDataException("El nombre del procedimiento es obligatorio.");
        }
        if (durationMinutes < MIN_DURATION_MINUTES || durationMinutes > MAX_DURATION_MINUTES) {
            throw new InvalidProcedureDataException(INVALID_DURATION_MESSAGE);
        }
        if (priceCop < 0) {
            throw new InvalidProcedureDataException(INVALID_PRICE_MESSAGE);
        }
        this.id = id;
        this.name = name.trim().replaceAll("\\s+", " ");
        this.durationMinutes = durationMinutes;
        this.priceCop = priceCop;
        this.active = active;
        this.dentistIds = normalize(dentistIds);
    }

    public static Procedure create(String name, int durationMinutes) {
        return new Procedure(null, name, durationMinutes, 0, true);
    }

    public static Procedure create(String name, int durationMinutes, int priceCop) {
        return new Procedure(null, name, durationMinutes, priceCop, true);
    }

    public static Procedure create(String name, int durationMinutes, List<Long> dentistIds) {
        return new Procedure(null, name, durationMinutes, 0, true, dentistIds);
    }

    public static Procedure create(
            String name, int durationMinutes, int priceCop, List<Long> dentistIds) {
        return new Procedure(null, name, durationMinutes, priceCop, true, dentistIds);
    }

    public Procedure changeActive(boolean active) {
        return new Procedure(id, name, durationMinutes, priceCop, active, dentistIds);
    }

    public Procedure changeDentists(List<Long> dentistIds) {
        return new Procedure(id, name, durationMinutes, priceCop, active, dentistIds);
    }

    public Procedure changeDetails(String name, int durationMinutes, int priceCop) {
        return new Procedure(id, name, durationMinutes, priceCop, active, dentistIds);
    }

    private static List<Long> normalize(List<Long> dentistIds) {
        if (dentistIds == null || dentistIds.isEmpty()) {
            return List.of();
        }
        return List.copyOf(new LinkedHashSet<>(dentistIds));
    }

    public Long id() {
        return id;
    }

    public String name() {
        return name;
    }

    public int durationMinutes() {
        return durationMinutes;
    }

    public int priceCop() {
        return priceCop;
    }

    public boolean isActive() {
        return active;
    }

    public List<Long> dentistIds() {
        return dentistIds;
    }
}
