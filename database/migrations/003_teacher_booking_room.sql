-- Slot bookings: a teacher's preferred day + time slot reserves one room. The column is nullable, so
-- projects saved before this feature keep their preferences (they simply reserve no room until a room is
-- chosen in step 4 Teachers). No foreign key: a project save deletes and re-inserts every project table.
ALTER TABLE teachers
  ADD COLUMN pref_room_id VARCHAR(64) NULL AFTER max_classes_per_day;
