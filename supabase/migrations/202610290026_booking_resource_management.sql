begin;

-- Admins could create a bookable room but never change its rules afterwards,
-- and nothing wrote app.resource_blackouts although approval, availability and
-- the week calendar already honour it. Admins now edit a room's policy, weekly
-- hours and features and close it for exams or repairs. A closure entered by
-- mistake can be removed until it ends (ended closures stay as history, which
-- the application enforces), and a feature can be taken off a room. The
-- existing Admin-only "for all" policies on both tables already cover DELETE.
grant delete on app.resource_blackouts, app.bookable_resource_features to fixflow_runtime;

commit;
