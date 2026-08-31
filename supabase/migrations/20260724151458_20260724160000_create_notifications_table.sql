/*
# Create notifications table

1. New Tables
- `notifications`
  - `id` (uuid, primary key)
  - `user_id` (uuid, nullable, references auth.users — if null, notification is broadcast to all users)
  - `type` (text, not null — category: stock_low, stock_out, repair_update, sale_created, repair_assigned, system)
  - `title` (text, not null — short title)
  - `message` (text, not null — body text)
  - `link` (text, nullable — optional URL path for navigation)
  - `read` (boolean, default false — whether the user has read it)
  - `created_at` (timestamptz, default now())

2. Indexes
- Index on `user_id` for filtering user-specific notifications
- Index on `read` for filtering unread notifications
- Index on `created_at` for ordering

3. Security
- Enable RLS on `notifications`.
- All authenticated users can read notifications (both broadcast and their own).
- All authenticated users can update the `read` status of their notifications.
- All authenticated users can delete their own notifications.
- Inserts are allowed for authenticated users (system-generated notifications).
*/

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  link text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_notifications" ON notifications;
CREATE POLICY "select_notifications" ON notifications FOR SELECT
  TO authenticated USING (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "insert_notifications" ON notifications;
CREATE POLICY "insert_notifications" ON notifications FOR INSERT
  TO authenticated WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "update_notifications" ON notifications;
CREATE POLICY "update_notifications" ON notifications FOR UPDATE
  TO authenticated USING (user_id IS NULL OR user_id = auth.uid())
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "delete_notifications" ON notifications;
CREATE POLICY "delete_notifications" ON notifications FOR DELETE
  TO authenticated USING (user_id IS NULL OR user_id = auth.uid());
