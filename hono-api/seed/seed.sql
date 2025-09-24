DELETE FROM choices;
DELETE FROM question_tags;
DELETE FROM questions;

-- Sample question 1
INSERT INTO questions (id, question, explanation, difficulty, locale, audience, category, created_at, updated_at)
VALUES ('q_001', 'Was ist die Hauptstadt von Österreich?', 'Wien ist die Hauptstadt.', 'easy', 'de-DE', 'kids', 'geographie', '2025-09-24T10:00:00Z', '2025-09-24T10:00:00Z');

INSERT INTO choices (id, question_id, text, is_correct) VALUES ('a', 'q_001', 'Wien', 1);
INSERT INTO choices (id, question_id, text, is_correct) VALUES ('b', 'q_001', 'Graz', 0);
INSERT INTO choices (id, question_id, text, is_correct) VALUES ('c', 'q_001', 'Linz', 0);

INSERT INTO question_tags (question_id, tag) VALUES ('q_001', 'europa');

-- Sample question 2
INSERT INTO questions (id, question, explanation, difficulty, locale, audience, category, created_at, updated_at)
VALUES ('q_002', '2 + 2 = ?', '', 'very-easy', 'de-DE', 'kids', 'mathe', '2025-09-24T10:00:00Z', '2025-09-24T10:00:00Z');

INSERT INTO choices (id, question_id, text, is_correct) VALUES ('a', 'q_002', '3', 0);
INSERT INTO choices (id, question_id, text, is_correct) VALUES ('b', 'q_002', '4', 1);
INSERT INTO choices (id, question_id, text, is_correct) VALUES ('c', 'q_002', '5', 0);

INSERT INTO question_tags (question_id, tag) VALUES ('q_002', 'mathe');

-- Goethe example (adult, medium)
INSERT INTO questions (id, question, explanation, difficulty, locale, audience, category, created_at, updated_at)
VALUES ('q_003', 'Wer schrieb ''Faust''?', 'Johann Wolfgang von Goethe ist der Autor des berühmten Dramas ''Faust''.', 'medium', 'de-DE', 'adult', 'literatur', '2025-09-24T10:00:00Z', '2025-09-24T10:00:00Z');

INSERT INTO choices (id, question_id, text, is_correct) VALUES ('a', 'q_003', 'Friedrich Schiller', 0);
INSERT INTO choices (id, question_id, text, is_correct) VALUES ('b', 'q_003', 'Johann Wolfgang von Goethe', 1);
INSERT INTO choices (id, question_id, text, is_correct) VALUES ('c', 'q_003', 'Heinrich Heine', 0);
INSERT INTO choices (id, question_id, text, is_correct) VALUES ('d', 'q_003', 'Franz Kafka', 0);

INSERT INTO question_tags (question_id, tag) VALUES ('q_003', 'deutsch');
INSERT INTO question_tags (question_id, tag) VALUES ('q_003', 'klassik');


