-- DEVELOPMENT ONLY. Course catalogue rows are flagged is_sample = true so they are never mistaken for real data.
-- Delete with:  delete from courses where is_sample;
insert into courses (slug,name,level,description,syllabus,duration_weeks,fee_amount,is_sample) values
 ('a1','Beginner Spanish','A1','Greetings, numbers, present tense and everyday conversation.','Module 1: Saludos y presentaciones\nModule 2: Números y rutinas\nModule 3: Verbos regulares',12,12000,true),
 ('a2','Elementary Spanish','A2','Past tenses, shopping, travel and short descriptions.','Module 1: Pretérito\nModule 2: Viajes\nModule 3: Compras',12,14000,true),
 ('b1','Intermediate Spanish','B1','Express opinions, narrate events and handle most situations.','Module 1: Subjuntivo básico\nModule 2: Narración\nModule 3: Opinión',16,18000,true),
 ('b2','Upper Intermediate Spanish','B2','Fluent, nuanced communication for work and study.','Module 1: Subjuntivo avanzado\nModule 2: Debate\nModule 3: Escritura formal',16,20000,true)
on conflict (slug) do nothing;
-- Create the first admin AFTER signing up through the app:
--   insert into user_roles (user_id, role) select id, 'admin' from profiles where email = 'you@example.com';
