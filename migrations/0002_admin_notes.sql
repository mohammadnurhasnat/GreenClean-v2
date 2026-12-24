-- Add optional internal admin notes for bookings and inquiries
ALTER TABLE bookings ADD COLUMN admin_note TEXT;
ALTER TABLE inquiries ADD COLUMN admin_note TEXT;
