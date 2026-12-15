-- Starter data for Milan: event categories and traditions, plus sample events so
-- the site isn't empty on day one. Sample events are marked is_sample = true and
-- the site labels them "Sample" everywhere. They are not real events, and there
-- are deliberately no sample vendors, outfits, reviews, or users.
--
-- Remove all sample events later with:
--   delete from public.events where is_sample;

insert into public.categories (id, name, color, sort_order) values
  ('garba', 'Garba', '#E8B15B', 1),
  ('diwali', 'Diwali', '#C89B3C', 2),
  ('eid', 'Eid', '#2F6B4F', 3),
  ('holi', 'Holi', '#D9467A', 4),
  ('vaisakhi', 'Vaisakhi', '#E07A1F', 5),
  ('music-arts', 'Music & Arts', '#2E7D7A', 6),
  ('wedding', 'Wedding', '#7A1230', 7),
  ('collegiate', 'Collegiate', '#5B463B', 8)
on conflict (id) do nothing;

insert into public.traditions (id, name, sort_order) values
  ('cultural', 'Cultural (everyone)', 1),
  ('hindu', 'Hindu', 2),
  ('muslim', 'Muslim', 3),
  ('sikh', 'Sikh', 4),
  ('christian', 'Christian', 5),
  ('jain', 'Jain', 6),
  ('buddhist', 'Buddhist', 7),
  ('zoroastrian', 'Zoroastrian', 8)
on conflict (id) do nothing;

insert into public.events (
  organizer_id, organizer_name, title, summary, description, category_id, tradition_id, age_group, age_note,
  event_date, start_time, end_time, venue_name, address, city, lat, lng, price, image_url, status, is_sample
) values
  (null, 'Sample organizer', 'Kerala Christmas Carol Night',
   'Malayalam carols, paper stars, and plum cake.',
   E'Local choirs sing carols in Malayalam and English, and families make paper-star lanterns together.\n\nDinner is appam with stew, followed by Kerala plum cake. Everyone is welcome, whatever you celebrate.',
   'music-arts', 'christian', 'all', null, '2026-12-19', '18:00', '21:00',
   'Town Hall Seattle', '1119 8th Ave, Seattle, WA 98101', 'Seattle', 47.6094, -122.3282, 5,
   'https://images.unsplash.com/photo-1765533505980-27298a6abb46', 'approved', true),

  (null, 'Sample organizer', 'Eastside South Asian Wedding Showcase',
   'Meet wedding vendors in one afternoon.',
   E'Planning a wedding? Meet decorators, caterers, mehndi artists, photographers, DJs, and bridal boutiques under one roof, with mandap displays and a runway show.',
   'wedding', 'cultural', 'all', null, '2027-01-17', '11:00', '17:00',
   'The Westin Bellevue', '600 Bellevue Way NE, Bellevue, WA 98004', 'Bellevue', 47.6163, -122.2013, 15,
   'https://images.unsplash.com/photo-1587271636175-90d58cdad458', 'approved', true),

  (null, 'Sample organizer', 'Sangeet Choreography Bootcamp',
   'Learn a full sangeet routine in one evening.',
   E'Bride''s squad, groom''s cousins, or just want to own the floor at the next family wedding? Learn a sangeet medley that works for every age and skill level.\n\nYou''ll leave with the routine on video and a counts cheat sheet.',
   'wedding', 'cultural', 'adults', '18+', '2027-02-13', '17:00', '20:00',
   'Old Redmond Schoolhouse Community Center', '16600 NE 80th St, Redmond, WA 98052', 'Redmond', 47.6723, -122.1177, 40,
   'https://images.unsplash.com/photo-1645264090488-a019de493023', 'approved', true),

  (null, 'Sample organizer', 'Ramadan Lantern-Making for Kids',
   'Build and decorate a fanoos to light up your home.',
   E'Kids build a paper fanoos, the traditional Ramadan lantern, with colored panels, cut-out stars, and a battery tea light, then hear a short story about Ramadan traditions around the world.\n\nAll materials are provided. Children of every background are welcome.',
   'eid', 'muslim', 'kids', 'Ages 5–12', '2027-02-20', '10:30', '12:00',
   'Bellevue Library', '1111 110th Ave NE, Bellevue, WA 98004', 'Bellevue', 47.6178, -122.1912, 10,
   'https://images.unsplash.com/photo-1605627079912-97c3810a11a4', 'approved', true),

  (null, 'Sample organizer', 'Ramadan Night Market & Community Iftar',
   'Break your fast together, then browse the market.',
   E'The market opens just before sunset, and iftar starts with dates, water, and a community meal.\n\nAfterward, browse modest fashion, attar, books, and sweets. A prayer space is set aside for maghrib and isha. Neighbors of every faith are welcome.',
   'eid', 'muslim', 'all', null, '2027-02-27', '17:30', '22:30',
   'Crossroads Bellevue', '15600 NE 8th St, Bellevue, WA 98008', 'Bellevue', 47.6181, -122.131, 0,
   'https://images.unsplash.com/photo-1561314945-0562f5b6d2c6', 'approved', true),

  (null, 'Sample organizer', 'Chand Raat Bazaar',
   'Bangles, mehndi, and late-night chai the night before Eid.',
   E'Chand Raat, the night the Eid moon is sighted, is for last-minute bangles, fresh mehndi, and staying out late with chai.\n\nThe date follows the moon, so it may move if Eid is announced for a different day.',
   'eid', 'muslim', 'all', null, '2027-03-09', '18:00', '23:00',
   'Redmond Town Center', '7525 166th Ave NE, Redmond, WA 98052', 'Redmond', 47.671, -122.118, 0,
   'https://images.unsplash.com/photo-1724720790533-160d6280fd81', 'approved', true),

  (null, 'Sample organizer', 'Eid al-Fitr Festival',
   'Rides, henna, nasheeds, and halal food for the whole family.',
   E'An Eid celebration with nasheeds, qawwali, and spoken word on the main stage, plus a kids'' carnival with face painting and a henna tent.\n\nThe food hall serves biryani, nihari, haleem, chapli kebabs, and sheer khurma, all halal.',
   'eid', 'muslim', 'all', null, '2027-03-13', '11:00', '18:00',
   'Seattle Center Armory', '305 Harrison St, Seattle, WA 98109', 'Seattle', 47.6215, -122.3509, 10,
   'https://images.unsplash.com/photo-1683155586907-3aa3642fda3e', 'approved', true),

  (null, 'Sample organizer', 'Holi at Marymoor Park',
   'Colors, dhol, and thandai.',
   E'A festival of colors with skin-safe color packs, color throws timed to live dhol, and a DJ stage.\n\nWear white, bring sunglasses, and plan for a little drizzle.',
   'holi', 'hindu', 'all', null, '2027-03-20', '11:00', '16:00',
   'Marymoor Park', '6046 W Lake Sammamish Pkwy NE, Redmond, WA 98052', 'Redmond', 47.6617, -122.1214, 10,
   'https://images.unsplash.com/photo-1603228254119-e6a4d095dc59', 'approved', true),

  (null, 'Sample organizer', 'Campus Holi on the Quad',
   'A free spring color celebration.',
   E'Free color, chai, and a student DJ lineup all afternoon. Open to students, alumni, and the whole community.\n\nWear clothes you''re happy to retire afterward.',
   'collegiate', 'hindu', 'all', null, '2027-03-27', '12:00', '15:00',
   'University of Washington Quad', 'Liberal Arts Quadrangle, Seattle, WA 98195', 'Seattle', 47.6576, -122.3074, 0,
   'https://images.unsplash.com/photo-1468234847176-28606331216a', 'approved', true),

  (null, 'Sample organizer', 'Vaisakhi Mela & Gatka Showcase',
   'Gatka, bhangra, and free langar by the lake.',
   E'Vaisakhi marks the Punjabi harvest and the founding of the Khalsa in 1699. Celebrate with gatka demonstrations, bhangra and giddha, and kirtan in the afternoon.\n\nFree langar, a vegetarian community meal, is served to anyone who sits down. Please cover your head in the langar area; scarves are available.',
   'vaisakhi', 'sikh', 'all', null, '2027-04-17', '11:00', '17:00',
   'Juanita Beach Park', '9703 NE Juanita Dr, Kirkland, WA 98034', 'Kirkland', 47.7063, -122.2129, 0,
   'https://images.unsplash.com/photo-1777151319380-ddb659c2ccd2', 'approved', true),

  (null, 'Sample organizer', 'Pohela Boishakh: Bengali New Year Mela',
   'Mask procession, baul music, and panta ilish.',
   E'Shubho Noboborsho! A mask procession, Rabindra Sangeet and baul folk music, and alpona painting for kids.\n\nWear red and white, and come hungry for panta ilish, fuchka, mishti doi, and roshogolla.',
   'music-arts', 'cultural', 'all', null, '2027-04-18', '11:00', '17:00',
   'Bellevue Downtown Park', '10201 NE 4th St, Bellevue, WA 98004', 'Bellevue', 47.6127, -122.2047, 15,
   'https://images.unsplash.com/photo-1767330855183-4b7f427a32ed', 'approved', true);
