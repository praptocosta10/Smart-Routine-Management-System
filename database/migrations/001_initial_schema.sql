CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
  setting_value LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS days (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  sort_order INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS time_slots (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  slot_group VARCHAR(16) NOT NULL,
  is_break BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL,
  UNIQUE KEY uq_time_slots_sort_order (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS rooms (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  type VARCHAR(32) NOT NULL,
  capacity INT UNSIGNED NULL,
  KEY ix_rooms_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS batches (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  department VARCHAR(100) NULL,
  student_count INT UNSIGNED NULL,
  KEY ix_batches_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS teachers (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  initial VARCHAR(32) NOT NULL,
  priority INT NOT NULL,
  email VARCHAR(254) NULL,
  max_classes_per_day INT UNSIGNED NULL,
  KEY ix_teachers_priority_name (priority, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS teacher_preferences (
  teacher_id VARCHAR(64) NOT NULL,
  preference_order INT UNSIGNED NOT NULL,
  day_id INT UNSIGNED NOT NULL,
  slot_id VARCHAR(64) NOT NULL,
  PRIMARY KEY (teacher_id, preference_order),
  UNIQUE KEY uq_teacher_preference_slot (teacher_id, day_id, slot_id),
  CONSTRAINT fk_teacher_preferences_teacher
    FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE CASCADE,
  CONSTRAINT fk_teacher_preferences_day
    FOREIGN KEY (day_id) REFERENCES days (id) ON DELETE CASCADE,
  CONSTRAINT fk_teacher_preferences_slot
    FOREIGN KEY (slot_id) REFERENCES time_slots (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS courses (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  code VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  teacher_id VARCHAR(64) NOT NULL,
  room_id VARCHAR(64) NOT NULL,
  batch_id VARCHAR(64) NOT NULL,
  type VARCHAR(32) NOT NULL,
  sessions_per_week INT UNSIGNED NOT NULL,
  duration_slots INT UNSIGNED NOT NULL,
  color VARCHAR(32) NULL,
  KEY ix_courses_code (code),
  KEY ix_courses_teacher (teacher_id),
  KEY ix_courses_room (room_id),
  KEY ix_courses_batch (batch_id),
  CONSTRAINT fk_courses_teacher
    FOREIGN KEY (teacher_id) REFERENCES teachers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_courses_room
    FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE RESTRICT,
  CONSTRAINT fk_courses_batch
    FOREIGN KEY (batch_id) REFERENCES batches (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS routine (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  course_id VARCHAR(64) NOT NULL,
  day_id INT UNSIGNED NOT NULL,
  start_slot_id VARCHAR(64) NOT NULL,
  duration_slots INT UNSIGNED NOT NULL,
  is_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  KEY ix_routine_day_start (day_id, start_slot_id),
  KEY ix_routine_course (course_id),
  CONSTRAINT fk_routine_course
    FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT fk_routine_day
    FOREIGN KEY (day_id) REFERENCES days (id) ON DELETE CASCADE,
  CONSTRAINT fk_routine_start_slot
    FOREIGN KEY (start_slot_id) REFERENCES time_slots (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS unscheduled (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  course_id VARCHAR(64) NOT NULL,
  session_index INT UNSIGNED NOT NULL,
  reason TEXT NOT NULL,
  KEY ix_unscheduled_course (course_id),
  CONSTRAINT fk_unscheduled_course
    FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
