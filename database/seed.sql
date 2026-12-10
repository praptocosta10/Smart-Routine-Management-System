INSERT INTO app_settings (setting_key, setting_value)
VALUES ('title', 'Information and Communication Engineering - Demo Timetable');

INSERT INTO days (id, name, sort_order) VALUES
  (1, 'Saturday', 0),
  (2, 'Sunday', 1),
  (3, 'Monday', 2),
  (4, 'Tuesday', 3),
  (5, 'Wednesday', 4);

INSERT INTO time_slots (id, label, slot_group, is_break, sort_order) VALUES
  ('slot-1', '08:20 - 09:50', 'morning', FALSE, 0),
  ('slot-2', '09:50 - 11:20', 'morning', FALSE, 1),
  ('slot-3', '11:20 - 12:50', 'morning', FALSE, 2),
  ('slot-4', '01:10 - 02:40', 'afternoon', FALSE, 3),
  ('slot-5', '02:40 - 04:10', 'afternoon', FALSE, 4);

INSERT INTO rooms (id, name, type, capacity) VALUES
  ('rm-402', 'Room 402', 'Theory', 70),
  ('lab-302', 'Lab 302', 'Lab', 40);

INSERT INTO batches (id, name, department, student_count) VALUES
  ('batch-l1t1', 'L1T1', 'ICE', 65);

INSERT INTO teachers (id, name, initial, priority, email, max_classes_per_day) VALUES
  ('t-akp', 'AKP', 'AKP', 2, NULL, 3),
  ('t-db', 'DB', 'DB', 2, NULL, 3);

INSERT INTO courses
  (id, code, title, teacher_id, room_id, batch_id, type, sessions_per_week, duration_slots, color)
VALUES
  ('course-ice-3143', 'ICE 3143', 'Digital Signal Processing', 't-akp', 'rm-402', 'batch-l1t1', 'theory', 2, 1, '#3b82f6'),
  ('course-ice-3144', 'ICE 3144', 'Digital Signal Processing Lab', 't-db', 'lab-302', 'batch-l1t1', 'lab', 1, 2, '#8b5cf6');

INSERT INTO routine (id, course_id, day_id, start_slot_id, duration_slots, is_manual_override) VALUES
  ('routine-ice-3143-sat', 'course-ice-3143', 1, 'slot-1', 1, FALSE),
  ('routine-ice-3143-mon', 'course-ice-3143', 3, 'slot-3', 1, FALSE),
  ('routine-ice-3144-sun', 'course-ice-3144', 2, 'slot-2', 2, FALSE);
