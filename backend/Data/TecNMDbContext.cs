using Microsoft.EntityFrameworkCore;
using TecNM.Api.Core.Entities;

namespace TecNM.Api.Data;

public sealed class TecNMDbContext(DbContextOptions<TecNMDbContext> options) : DbContext(options)
{
    public DbSet<Person> People => Set<Person>();
    public DbSet<AcademicProgram> Programs => Set<AcademicProgram>();
    public DbSet<Department> Departments => Set<Department>();
    public DbSet<Student> Students => Set<Student>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<User> Users => Set<User>();
    public DbSet<Psychologist> Psychologists => Set<Psychologist>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<ClinicalInstrument> ClinicalInstruments => Set<ClinicalInstrument>();
    public DbSet<InstrumentItem> InstrumentItems => Set<InstrumentItem>();
    public DbSet<AssistSubstance> AssistSubstances => Set<AssistSubstance>();
    public DbSet<StudentAssessment> StudentAssessments => Set<StudentAssessment>();
    public DbSet<ScreeningImport> ScreeningImports => Set<ScreeningImport>();
    public DbSet<ScreeningSubmission> ScreeningSubmissions => Set<ScreeningSubmission>();
    public DbSet<StudentLatestScreening> StudentLatestScreenings => Set<StudentLatestScreening>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        var people = modelBuilder.Entity<Person>();
        people.ToTable("people", table =>
        {
            table.HasCheckConstraint("ck_people_email", "institutional_email = lower(btrim(institutional_email)) AND institutional_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'");
            table.HasCheckConstraint("ck_people_name", "length(btrim(first_name)) > 0");
            table.HasCheckConstraint("ck_people_curp", "curp IS NULL OR curp ~ '^[A-Z0-9]{18}$'");
            table.HasCheckConstraint("ck_people_rfc", "rfc IS NULL OR rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'");
        });
        people.HasKey(item => item.Id).HasName("pk_people");
        people.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        people.Property(item => item.FirstName).HasColumnName("first_name").HasMaxLength(100).IsRequired();
        people.Property(item => item.LastName).HasColumnName("last_name").HasMaxLength(100);
        people.Property(item => item.SecondLastName).HasColumnName("second_last_name").HasMaxLength(100);
        people.Property(item => item.InstitutionalEmail).HasColumnName("institutional_email").HasMaxLength(254).IsRequired();
        people.Property(item => item.PersonalEmail).HasColumnName("personal_email").HasMaxLength(254);
        people.Property(item => item.BirthDate).HasColumnName("birth_date");
        people.Property(item => item.BirthPlace).HasColumnName("birth_place").HasMaxLength(160);
        people.Property(item => item.Sex).HasColumnName("sex").HasMaxLength(30);
        people.Property(item => item.Nationality).HasColumnName("nationality").HasMaxLength(80);
        people.Property(item => item.Curp).HasColumnName("curp").HasMaxLength(18);
        people.Property(item => item.Rfc).HasColumnName("rfc").HasMaxLength(13);
        people.Property(item => item.Phone).HasColumnName("phone").HasMaxLength(30);
        people.Property(item => item.MobilePhone).HasColumnName("mobile_phone").HasMaxLength(30);
        people.Property(item => item.Street).HasColumnName("street").HasMaxLength(120);
        people.Property(item => item.AddressNumber).HasColumnName("address_number").HasMaxLength(30);
        people.Property(item => item.Neighborhood).HasColumnName("neighborhood").HasMaxLength(100);
        people.Property(item => item.PostalCode).HasColumnName("postal_code").HasMaxLength(10);
        people.Property(item => item.City).HasColumnName("city").HasMaxLength(100);
        people.Property(item => item.State).HasColumnName("state").HasMaxLength(100);
        people.Property(item => item.Country).HasColumnName("country").HasMaxLength(80);
        people.Property(item => item.EmergencyContactName).HasColumnName("emergency_contact_name").HasMaxLength(160);
        people.Property(item => item.EmergencyContactPhone).HasColumnName("emergency_contact_phone").HasMaxLength(30);
        people.Property(item => item.EmergencyContactRelationship).HasColumnName("emergency_contact_relationship").HasMaxLength(60);
        people.HasIndex(item => item.InstitutionalEmail).IsUnique().HasDatabaseName("uq_people_institutional_email");
        people.HasIndex(item => item.Curp).IsUnique().HasDatabaseName("uq_people_curp");
        people.HasIndex(item => item.Rfc).IsUnique().HasDatabaseName("uq_people_rfc");

        var programs = modelBuilder.Entity<AcademicProgram>();
        programs.ToTable("programs", table =>
        {
            table.HasCheckConstraint("ck_programs_code", "length(btrim(code)) > 0");
        });
        programs.HasKey(item => item.Id).HasName("pk_programs");
        programs.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        programs.Property(item => item.Code).HasColumnName("code").HasMaxLength(30).IsRequired();
        programs.Property(item => item.Name).HasColumnName("name").HasMaxLength(160).IsRequired();
        programs.Property(item => item.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
        programs.HasIndex(item => item.Code).IsUnique().HasDatabaseName("uq_programs_code");

        var departments = modelBuilder.Entity<Department>();
        departments.ToTable("departments", table =>
        {
            table.HasCheckConstraint("ck_departments_code", "length(btrim(code)) > 0");
        });
        departments.HasKey(item => item.Id).HasName("pk_departments");
        departments.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        departments.Property(item => item.Code).HasColumnName("code").HasMaxLength(30).IsRequired();
        departments.Property(item => item.Name).HasColumnName("name").HasMaxLength(160).IsRequired();
        departments.Property(item => item.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
        departments.HasIndex(item => item.Code).IsUnique().HasDatabaseName("uq_departments_code");

        var students = modelBuilder.Entity<Student>();
        students.ToTable("students", table =>
        {
            table.HasCheckConstraint("ck_students_student_number", "student_number = upper(btrim(student_number)) AND length(student_number) > 0");
            table.HasCheckConstraint("ck_students_admission_year", "admission_year BETWEEN 1900 AND 2200");
            table.HasCheckConstraint("ck_students_status", "status IN ('Active', 'TemporaryLeave', 'Withdrawn', 'Graduated')");
            table.HasCheckConstraint("ck_students_enrollment", "NOT is_enrolled OR status = 'Active'");
        });
        students.HasKey(item => item.PersonId).HasName("pk_students");
        students.Property(item => item.PersonId).HasColumnName("person_id").IsRequired();
        students.Property(item => item.StudentNumber).HasColumnName("student_number").HasMaxLength(20).IsRequired();
        students.Property(item => item.ProgramId).HasColumnName("program_id").IsRequired();
        students.Property(item => item.AdmissionYear).HasColumnName("admission_year").IsRequired();
        students.Property(item => item.AdmissionTerm).HasColumnName("admission_term").HasMaxLength(40);
        students.Property(item => item.Generation).HasColumnName("generation").HasMaxLength(30);
        students.Property(item => item.Modality).HasColumnName("modality").HasMaxLength(40);
        students.Property(item => item.CurriculumCode).HasColumnName("curriculum_code").HasMaxLength(50);
        students.Property(item => item.Specialty).HasColumnName("specialty").HasMaxLength(160);
        students.Property(item => item.Status).HasColumnName("status").HasMaxLength(20).IsRequired();
        students.Property(item => item.IsEnrolled).HasColumnName("is_enrolled").IsRequired();
        students.HasIndex(item => item.StudentNumber).IsUnique().HasDatabaseName("uq_students_student_number");
        students.HasOne(item => item.Person).WithOne(item => item.Student).HasForeignKey<Student>(item => item.PersonId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_students_people");
        students.HasOne(item => item.Program).WithMany().HasForeignKey(item => item.ProgramId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_students_programs");
        students.HasIndex(item => item.ProgramId).HasDatabaseName("ix_students_program_id");

        var employees = modelBuilder.Entity<Employee>();
        employees.ToTable("employees", table =>
        {
            table.HasCheckConstraint("ck_employees_employee_number", "employee_number = upper(btrim(employee_number)) AND length(employee_number) > 0");
            table.HasCheckConstraint("ck_employees_type", "is_teacher OR is_administrative");
        });
        employees.HasKey(item => item.PersonId).HasName("pk_employees");
        employees.Property(item => item.PersonId).HasColumnName("person_id").IsRequired();
        employees.Property(item => item.EmployeeNumber).HasColumnName("employee_number").HasMaxLength(20).IsRequired();
        employees.Property(item => item.DepartmentId).HasColumnName("department_id").IsRequired();
        employees.Property(item => item.JobTitle).HasColumnName("job_title").HasMaxLength(160).IsRequired();
        employees.Property(item => item.HireDate).HasColumnName("hire_date");
        employees.Property(item => item.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
        employees.Property(item => item.IsTeacher).HasColumnName("is_teacher").IsRequired();
        employees.Property(item => item.IsAdministrative).HasColumnName("is_administrative").IsRequired();
        employees.Property(item => item.Degree).HasColumnName("degree").HasMaxLength(160);
        employees.Property(item => item.ProfessionalLicense).HasColumnName("professional_license").HasMaxLength(30);
        employees.HasIndex(item => item.EmployeeNumber).IsUnique().HasDatabaseName("uq_employees_employee_number");
        employees.HasOne(item => item.Person).WithOne(item => item.Employee).HasForeignKey<Employee>(item => item.PersonId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_employees_people");
        employees.HasOne(item => item.Department).WithMany().HasForeignKey(item => item.DepartmentId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_employees_departments");
        employees.HasIndex(item => item.DepartmentId).HasDatabaseName("ix_employees_department_id");

        var psychologists = modelBuilder.Entity<Psychologist>();
        psychologists.ToTable("psychologists");
        psychologists.HasKey(item => item.PersonId).HasName("pk_psychologists");
        psychologists.Property(item => item.PersonId).HasColumnName("person_id").IsRequired();
        psychologists.Property(item => item.LicenseNumber).HasColumnName("license_number").HasMaxLength(30);
        psychologists.Property(item => item.Specialty).HasColumnName("specialty").HasMaxLength(160);
        psychologists.Property(item => item.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
        psychologists.HasOne(item => item.Employee).WithOne(item => item.Psychologist).HasForeignKey<Psychologist>(item => item.PersonId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_psychologists_employees");

        var users = modelBuilder.Entity<User>();
        users.ToTable("users", table =>
        {
            table.HasCheckConstraint("ck_users_role", "role IN ('Admin', 'User')");
            table.HasCheckConstraint("ck_users_username", "username = lower(btrim(username)) AND length(username) > 0");
        });
        users.HasKey(item => item.Id).HasName("pk_users");
        users.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        users.Property(item => item.PersonId).HasColumnName("person_id").IsRequired();
        users.Property(item => item.Username).HasColumnName("username").HasMaxLength(64).IsRequired();
        users.Property(item => item.Password).HasColumnName("password").HasMaxLength(512).IsRequired();
        users.Property(item => item.Role).HasColumnName("role").HasMaxLength(16).IsRequired();
        users.Property(item => item.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
        users.Property(item => item.CreatedAt).HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP").IsRequired();
        users.HasIndex(item => item.Username).IsUnique().HasDatabaseName("uq_users_username");
        users.HasIndex(item => item.PersonId).IsUnique().HasDatabaseName("uq_users_person_id");
        users.HasOne(item => item.Person).WithOne().HasForeignKey<User>(item => item.PersonId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_users_people");

        var appointments = modelBuilder.Entity<Appointment>();
        appointments.ToTable("appointments", table =>
        {
            table.HasCheckConstraint("ck_appointments_status", "status IN ('Scheduled', 'Completed', 'Cancelled', 'NoShow')");
            table.HasCheckConstraint("ck_appointments_duration", "duration_min BETWEEN 15 AND 180");
            table.HasCheckConstraint("ck_appointments_reason", "length(btrim(reason)) > 0");
        });
        appointments.HasKey(item => item.Id).HasName("pk_appointments");
        appointments.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        appointments.Property(item => item.PsychologistId).HasColumnName("psychologist_id").IsRequired();
        appointments.Property(item => item.StudentId).HasColumnName("student_id").IsRequired();
        appointments.Property(item => item.ScheduledAt).HasColumnName("scheduled_at").IsRequired();
        appointments.Property(item => item.DurationMin).HasColumnName("duration_min").HasDefaultValue(60).IsRequired();
        appointments.Property(item => item.Reason).HasColumnName("reason").IsRequired();
        appointments.Property(item => item.Status).HasColumnName("status").HasMaxLength(20).HasDefaultValue("Scheduled").IsRequired();
        appointments.Property(item => item.Notes).HasColumnName("notes");
        appointments.Property(item => item.CreatedAt).HasColumnName("created_at").HasDefaultValueSql("CURRENT_TIMESTAMP").IsRequired();
        appointments.Property(item => item.CreatedBy).HasColumnName("created_by").HasMaxLength(254).IsRequired();
        appointments.HasOne(item => item.Psychologist).WithMany().HasForeignKey(item => item.PsychologistId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_appointments_psychologists");
        appointments.HasOne(item => item.Student).WithMany().HasForeignKey(item => item.StudentId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_appointments_students");
        appointments.HasIndex(item => new { item.PsychologistId, item.ScheduledAt }).HasDatabaseName("ix_appointments_psychologist_scheduled");
        appointments.HasIndex(item => item.StudentId).HasDatabaseName("ix_appointments_student_id");
        appointments.HasIndex(item => new { item.PsychologistId, item.ScheduledAt }).IsUnique().HasFilter("status = 'Scheduled'").HasDatabaseName("uq_appointments_psychologist_slot");

        var instruments = modelBuilder.Entity<ClinicalInstrument>();
        instruments.ToTable("clinical_instruments", table =>
        {
            table.HasCheckConstraint("ck_clinical_instruments_type", "instrument_type IN ('Standard', 'Subscale', 'Matrix')");
        });
        instruments.HasKey(item => item.Id).HasName("pk_clinical_instruments");
        instruments.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        instruments.Property(item => item.Code).HasColumnName("code").HasMaxLength(20).IsRequired();
        instruments.Property(item => item.Name).HasColumnName("name").HasMaxLength(160).IsRequired();
        instruments.Property(item => item.Description).HasColumnName("description");
        instruments.Property(item => item.Population).HasColumnName("population").HasMaxLength(160);
        instruments.Property(item => item.EvalPeriod).HasColumnName("eval_period").HasMaxLength(80);
        instruments.Property(item => item.TotalItems).HasColumnName("total_items").IsRequired();
        instruments.Property(item => item.MaxScore).HasColumnName("max_score");
        instruments.Property(item => item.InstrumentType).HasColumnName("instrument_type").HasMaxLength(20).HasDefaultValue("Standard").IsRequired();
        instruments.Property(item => item.IsActive).HasColumnName("is_active").HasDefaultValue(true).IsRequired();
        instruments.HasIndex(item => item.Code).IsUnique().HasDatabaseName("uq_clinical_instruments_code");

        var items = modelBuilder.Entity<InstrumentItem>();
        items.ToTable("instrument_items");
        items.HasKey(item => item.Id).HasName("pk_instrument_items");
        items.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        items.Property(item => item.InstrumentId).HasColumnName("instrument_id").IsRequired();
        items.Property(item => item.ItemNumber).HasColumnName("item_number").IsRequired();
        items.Property(item => item.QuestionText).HasColumnName("question_text").IsRequired();
        items.Property(item => item.Subscale).HasColumnName("subscale").HasMaxLength(80);
        items.Property(item => item.IsCriticalFlag).HasColumnName("is_critical_flag").HasDefaultValue(false).IsRequired();
        items.Property(item => item.ResponseOptions).HasColumnName("response_options").HasColumnType("jsonb").IsRequired();
        items.Property(item => item.SortOrder).HasColumnName("sort_order").IsRequired();
        items.HasIndex(item => new { item.InstrumentId, item.ItemNumber }).IsUnique().HasDatabaseName("uq_instrument_items_number");
        items.HasOne(item => item.Instrument).WithMany(item => item.Items).HasForeignKey(item => item.InstrumentId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_instrument_items_instruments");

        var substances = modelBuilder.Entity<AssistSubstance>();
        substances.ToTable("assist_substances");
        substances.HasKey(item => item.Id).HasName("pk_assist_substances");
        substances.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        substances.Property(item => item.Name).HasColumnName("name").HasMaxLength(80).IsRequired();
        substances.Property(item => item.SortOrder).HasColumnName("sort_order").IsRequired();
        substances.HasIndex(item => item.Name).IsUnique().HasDatabaseName("uq_assist_substances_name");

        var assessments = modelBuilder.Entity<StudentAssessment>();
        assessments.ToTable("student_assessments", table =>
        {
            table.HasCheckConstraint("ck_student_assessments_critical", "critical_flag = false OR critical_details IS NOT NULL");
        });
        assessments.HasKey(item => item.Id).HasName("pk_student_assessments");
        assessments.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        assessments.Property(item => item.RequestId).HasColumnName("request_id").IsRequired();
        assessments.Property(item => item.StudentId).HasColumnName("student_id").IsRequired();
        assessments.Property(item => item.InstrumentId).HasColumnName("instrument_id").IsRequired();
        assessments.Property(item => item.PsychologistId).HasColumnName("psychologist_id").IsRequired();
        assessments.Property(item => item.AppointmentId).HasColumnName("appointment_id");
        assessments.Property(item => item.RawAnswers).HasColumnName("raw_answers").HasColumnType("jsonb").IsRequired();
        assessments.Property(item => item.ComputedScores).HasColumnName("computed_scores").HasColumnType("jsonb").IsRequired();
        assessments.Property(item => item.TotalScore).HasColumnName("total_score");
        assessments.Property(item => item.RiskLevel).HasColumnName("risk_level").HasMaxLength(60).IsRequired();
        assessments.Property(item => item.CriticalFlag).HasColumnName("critical_flag").HasDefaultValue(false).IsRequired();
        assessments.Property(item => item.CriticalDetails).HasColumnName("critical_details");
        assessments.Property(item => item.TraumaticEvent).HasColumnName("traumatic_event");
        assessments.Property(item => item.Notes).HasColumnName("notes");
        assessments.Property(item => item.AppliedAt).HasColumnName("applied_at").HasDefaultValueSql("CURRENT_TIMESTAMP").IsRequired();
        assessments.Property(item => item.CreatedBy).HasColumnName("created_by").HasMaxLength(254).IsRequired();
        assessments.HasIndex(item => new { item.PsychologistId, item.RequestId }).IsUnique().HasDatabaseName("uq_student_assessments_request");
        assessments.HasIndex(item => new { item.StudentId, item.AppliedAt }).HasDatabaseName("ix_student_assessments_student_applied");
        assessments.HasIndex(item => new { item.PsychologistId, item.AppliedAt }).HasDatabaseName("ix_student_assessments_psychologist_applied");
        assessments.HasOne(item => item.Student).WithMany().HasForeignKey(item => item.StudentId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_student_assessments_students");
        assessments.HasOne(item => item.Instrument).WithMany().HasForeignKey(item => item.InstrumentId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_student_assessments_instruments");
        assessments.HasOne<Psychologist>().WithMany().HasForeignKey(item => item.PsychologistId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_student_assessments_psychologists");
        assessments.HasOne<Appointment>().WithMany().HasForeignKey(item => item.AppointmentId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_student_assessments_appointments");
        assessments.Property(item => item.Source).HasColumnName("source").HasMaxLength(20).HasDefaultValue("Manual").IsRequired();
        assessments.Property(item => item.SubmissionId).HasColumnName("submission_id");
        assessments.HasOne(item => item.Submission).WithMany().HasForeignKey(item => item.SubmissionId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_student_assessments_submissions");
        assessments.HasIndex(item => new { item.SubmissionId, item.InstrumentId }).IsUnique().HasFilter("submission_id IS NOT NULL").HasDatabaseName("uq_student_assessments_submission_instrument");

        var imports = modelBuilder.Entity<ScreeningImport>();
        imports.ToTable("screening_imports", table =>
        {
            table.HasCheckConstraint("ck_screening_imports_source", "source IN ('Csv', 'GoogleSheets')");
        });
        imports.HasKey(item => item.Id).HasName("pk_screening_imports");
        imports.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        imports.Property(item => item.PsychologistId).HasColumnName("psychologist_id").IsRequired();
        imports.Property(item => item.Source).HasColumnName("source").HasMaxLength(20).IsRequired();
        imports.Property(item => item.FileName).HasColumnName("file_name").HasMaxLength(260);
        imports.Property(item => item.FileSha256).HasColumnName("file_sha256").HasMaxLength(64).IsFixedLength();
        imports.Property(item => item.TotalRows).HasColumnName("total_rows").IsRequired();
        imports.Property(item => item.NewRows).HasColumnName("new_rows").IsRequired();
        imports.Property(item => item.DuplicateRows).HasColumnName("duplicate_rows").IsRequired();
        imports.Property(item => item.ErrorRows).HasColumnName("error_rows").IsRequired();
        imports.Property(item => item.CreatedStudents).HasColumnName("created_students").IsRequired();
        imports.Property(item => item.AssessmentsCreated).HasColumnName("assessments_created").IsRequired();
        imports.Property(item => item.CriticalCount).HasColumnName("critical_count").IsRequired();
        imports.Property(item => item.ImportedAt).HasColumnName("imported_at").HasDefaultValueSql("CURRENT_TIMESTAMP").IsRequired();
        imports.Property(item => item.CreatedBy).HasColumnName("created_by").HasMaxLength(254).IsRequired();
        imports.HasIndex(item => new { item.PsychologistId, item.ImportedAt }).HasDatabaseName("ix_screening_imports_psychologist_imported");
        imports.HasOne<Psychologist>().WithMany().HasForeignKey(item => item.PsychologistId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_screening_imports_psychologists");

        var submissions = modelBuilder.Entity<ScreeningSubmission>();
        submissions.ToTable("screening_submissions", table =>
        {
            table.HasCheckConstraint("ck_screening_submissions_semester", "semester IS NULL OR semester BETWEEN 1 AND 15");
        });
        submissions.HasKey(item => item.Id).HasName("pk_screening_submissions");
        submissions.Property(item => item.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()").IsRequired();
        submissions.Property(item => item.ImportId).HasColumnName("import_id").IsRequired();
        submissions.Property(item => item.StudentId).HasColumnName("student_id").IsRequired();
        submissions.Property(item => item.SubmittedAt).HasColumnName("submitted_at").IsRequired();
        submissions.Property(item => item.Semester).HasColumnName("semester");
        submissions.Property(item => item.SourceRow).HasColumnName("source_row").IsRequired();
        submissions.Property(item => item.StudentCreated).HasColumnName("student_created").HasDefaultValue(false).IsRequired();
        submissions.HasIndex(item => new { item.StudentId, item.SubmittedAt }).IsUnique().HasDatabaseName("uq_screening_submissions_key");
        submissions.HasIndex(item => item.ImportId).HasDatabaseName("ix_screening_submissions_import");
        submissions.HasIndex(item => item.SubmittedAt).HasDatabaseName("ix_screening_submissions_submitted");
        submissions.HasOne(item => item.Import).WithMany().HasForeignKey(item => item.ImportId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_screening_submissions_imports");
        submissions.HasOne(item => item.Student).WithMany().HasForeignKey(item => item.StudentId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("fk_screening_submissions_students");

        var latest = modelBuilder.Entity<StudentLatestScreening>();
        latest.HasNoKey().ToView("v_student_latest_screening");
        latest.Property(item => item.StudentId).HasColumnName("student_id");
        latest.Property(item => item.LatestSubmissionId).HasColumnName("latest_submission_id");
        latest.Property(item => item.LatestSubmittedAt).HasColumnName("latest_submitted_at");
        latest.Property(item => item.LatestSemester).HasColumnName("latest_semester");
        latest.Property(item => item.LatestImportId).HasColumnName("latest_import_id");
        latest.Property(item => item.SubmissionsCount).HasColumnName("submissions_count");
        latest.Property(item => item.LatestCritical).HasColumnName("latest_critical");
        latest.Property(item => item.HistoryCritical).HasColumnName("history_critical");
        latest.HasOne(item => item.Student).WithMany().HasForeignKey(item => item.StudentId);
    }
}
