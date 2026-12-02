-- Frozen schema and representative rows from before the ATS extension.
PRAGMA foreign_keys = ON;

CREATE TABLE demo_seeds (
	version INTEGER NOT NULL,
	created_at DATETIME NOT NULL,
	PRIMARY KEY (version)
);

CREATE TABLE users (
	id INTEGER NOT NULL,
	email VARCHAR(254) NOT NULL,
	name VARCHAR(120) NOT NULL,
	password_hash VARCHAR(255) NOT NULL,
	role VARCHAR(10) NOT NULL,
	created_at DATETIME NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (email),
	CONSTRAINT role CHECK (role IN ('employer', 'virtual_hr'))
);

CREATE TABLE employer_hr_memberships (
	employer_id INTEGER NOT NULL,
	virtual_hr_id INTEGER NOT NULL,
	PRIMARY KEY (employer_id, virtual_hr_id),
	FOREIGN KEY(employer_id) REFERENCES users (id),
	FOREIGN KEY(virtual_hr_id) REFERENCES users (id)
);

CREATE INDEX ix_memberships_virtual_hr ON employer_hr_memberships (virtual_hr_id, employer_id);

CREATE TABLE tasks (
	id INTEGER NOT NULL,
	title VARCHAR(160) NOT NULL,
	description TEXT NOT NULL,
	employer_id INTEGER NOT NULL,
	assignee_id INTEGER NOT NULL,
	priority VARCHAR(6) NOT NULL,
	status VARCHAR(11) NOT NULL,
	progress INTEGER NOT NULL,
	due_at DATETIME,
	created_at DATETIME NOT NULL,
	updated_at DATETIME NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(employer_id, assignee_id) REFERENCES employer_hr_memberships (employer_id, virtual_hr_id),
	UNIQUE (id, employer_id, assignee_id),
	CONSTRAINT ck_task_progress CHECK (progress BETWEEN 0 AND 100),
	CONSTRAINT ck_task_pending CHECK (status != 'pending' OR progress = 0),
	CONSTRAINT ck_task_completed CHECK (status != 'completed' OR progress = 100),
	CONSTRAINT priority CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
	CONSTRAINT taskstatus CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled'))
);

CREATE INDEX ix_tasks_assignee_updated ON tasks (assignee_id, updated_at);

CREATE INDEX ix_tasks_employer_updated ON tasks (employer_id, updated_at);

CREATE TABLE interviews (
	id INTEGER NOT NULL,
	employer_id INTEGER NOT NULL,
	scheduled_by_id INTEGER NOT NULL,
	task_id INTEGER,
	candidate_name VARCHAR(120) NOT NULL,
	candidate_email VARCHAR(254) NOT NULL,
	job_title VARCHAR(160) NOT NULL,
	starts_at DATETIME NOT NULL,
	ends_at DATETIME NOT NULL,
	duration_minutes INTEGER NOT NULL,
	mode VARCHAR(5) NOT NULL,
	status VARCHAR(11) NOT NULL,
	created_at DATETIME NOT NULL,
	updated_at DATETIME NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(employer_id, scheduled_by_id) REFERENCES employer_hr_memberships (employer_id, virtual_hr_id),
	FOREIGN KEY(task_id, employer_id, scheduled_by_id) REFERENCES tasks (id, employer_id, assignee_id),
	CONSTRAINT ck_interview_duration CHECK (duration_minutes BETWEEN 1 AND 480),
	CONSTRAINT ck_interview_window CHECK (ends_at > starts_at),
	CONSTRAINT interviewmode CHECK (mode IN ('voice', 'video', 'chat')),
	CONSTRAINT interviewstatus CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled'))
);

CREATE INDEX ix_interviews_employer_start ON interviews (employer_id, starts_at);

CREATE INDEX ix_interviews_scheduler_start ON interviews (scheduled_by_id, starts_at);

CREATE INDEX ix_interviews_task ON interviews (task_id);

CREATE UNIQUE INDEX uq_interview_scheduler_in_progress ON interviews (scheduled_by_id) WHERE status = 'in_progress';

CREATE TABLE task_updates (
	id INTEGER NOT NULL,
	task_id INTEGER NOT NULL,
	author_id INTEGER NOT NULL,
	previous_status VARCHAR(11),
	previous_progress INTEGER,
	status VARCHAR(11) NOT NULL,
	progress INTEGER NOT NULL,
	note TEXT,
	created_at DATETIME NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_task_update_progress CHECK (progress BETWEEN 0 AND 100),
	CONSTRAINT ck_task_update_previous_progress CHECK (previous_progress IS NULL OR previous_progress BETWEEN 0 AND 100),
	FOREIGN KEY(task_id) REFERENCES tasks (id),
	FOREIGN KEY(author_id) REFERENCES users (id),
	CONSTRAINT taskstatus CHECK (previous_status IN ('pending', 'in_progress', 'completed', 'cancelled')),
	CONSTRAINT taskstatus CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled'))
);

CREATE INDEX ix_task_updates_task_time ON task_updates (task_id, created_at, id);

INSERT INTO users VALUES
  (1, 'employer@example.com', 'Legacy Employer', 'fixture-employer-hash', 'employer', '2025-01-01 10:00:00'),
  (2, 'hr@example.com', 'Legacy HR', 'fixture-hr-hash', 'virtual_hr', '2025-01-01 10:00:00');
INSERT INTO employer_hr_memberships VALUES (1, 2);
INSERT INTO tasks (id, title, description, employer_id, assignee_id, priority, status, progress, created_at, updated_at) VALUES
  (1, 'Screen frontend applicants', 'Original task', 1, 2, 'high', 'in_progress', 45, '2025-01-01 10:00:00', '2025-01-01 11:00:00'),
  (2, 'Shortlist product designers', 'Original task', 1, 2, 'urgent', 'pending', 0, '2025-01-01 10:00:00', '2025-01-01 10:00:00'),
  (3, 'Review support role applications', 'Original task', 1, 2, 'medium', 'completed', 100, '2025-01-01 10:00:00', '2025-01-01 11:30:00');
INSERT INTO task_updates VALUES
  (1, 1, 2, 'in_progress', 20, 'in_progress', 45, 'Original progress note', '2025-01-01 11:00:00');
INSERT INTO interviews (id, employer_id, scheduled_by_id, task_id, candidate_name, candidate_email, job_title, starts_at, ends_at, duration_minutes, mode, status, created_at, updated_at) VALUES
  (1, 1, 2, 1, 'Anika Rao', 'anika.rao@example.com', 'Frontend Engineer', '2025-01-02 05:30:00', '2025-01-02 06:00:00', 30, 'voice', 'scheduled', '2025-01-01 10:00:00', '2025-01-01 10:00:00'),
  (2, 1, 2, 2, 'Milan Das', 'milan.das@example.com', 'Product Designer', '2025-01-03 05:30:00', '2025-01-03 06:00:00', 30, 'video', 'scheduled', '2025-01-01 10:00:00', '2025-01-01 10:00:00'),
  (3, 1, 2, 3, 'Tara Sen', 'tara.sen@example.com', 'Support Associate', '2025-01-04 05:30:00', '2025-01-04 06:00:00', 30, 'chat', 'completed', '2025-01-01 10:00:00', '2025-01-01 10:30:00');
INSERT INTO demo_seeds VALUES (1, '2025-01-01 10:00:00');
PRAGMA user_version = 1;
