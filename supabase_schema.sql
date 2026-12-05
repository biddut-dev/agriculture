-- =========================================================================
-- BDকৃষিবিদ (BD Krishibid) - Supabase Database Schema Script
-- =========================================================================
-- Paste this entire script into your Supabase project's SQL Editor and click RUN.
-- This will create all required tables, setup references, disable RLS for ease of demo,
-- and seed initial dummy users/market pricing.

-- 1. DROP Existing Tables if any (Uncomment if resetting your database)
-- DROP TABLE IF EXISTS agri_prescriptions CASCADE;
-- DROP TABLE IF EXISTS agri_consultations CASCADE;
-- DROP TABLE IF EXISTS agri_diagnoses CASCADE;
-- DROP TABLE IF EXISTS agri_officer_profiles CASCADE;
-- DROP TABLE IF EXISTS agri_chat_sessions CASCADE;
-- DROP TABLE IF EXISTS agri_price_history CASCADE;
-- DROP TABLE IF EXISTS agri_market_prices CASCADE;
-- DROP TABLE IF EXISTS agri_users CASCADE;

-- 2. CREATE tables

-- Users Table
CREATE TABLE IF NOT EXISTS agri_users (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT CHECK (role IN ('farmer', 'officer', 'admin')) NOT NULL,
  district TEXT NOT NULL,
  crop_types TEXT[] DEFAULT '{}',
  avatar_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Officer Profiles Table
CREATE TABLE IF NOT EXISTS agri_officer_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES agri_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  bio TEXT DEFAULT '',
  specialties TEXT[] DEFAULT '{}',
  district TEXT NOT NULL,
  fee_per_session NUMERIC DEFAULT 100,
  rating NUMERIC DEFAULT 5.0,
  total_sessions INTEGER DEFAULT 0,
  verified BOOLEAN DEFAULT FALSE,
  available_slots TEXT[] DEFAULT '{}'
);

-- AI Diagnoses Table
CREATE TABLE IF NOT EXISTS agri_diagnoses (
  id TEXT PRIMARY KEY,
  farmer_id TEXT REFERENCES agri_users(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  disease_name TEXT NOT NULL,
  severity TEXT CHECK (severity IN ('healthy', 'mild', 'moderate', 'severe')) NOT NULL,
  treatment_text TEXT NOT NULL,
  medicine_name TEXT NOT NULL,
  medicine_url TEXT DEFAULT '',
  confidence_score NUMERIC DEFAULT 0.0,
  crop_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Officer Consultations / Booking Table
CREATE TABLE IF NOT EXISTS agri_consultations (
  id TEXT PRIMARY KEY,
  farmer_id TEXT REFERENCES agri_users(id) ON DELETE CASCADE,
  farmer_name TEXT,
  officer_id TEXT REFERENCES agri_users(id) ON DELETE CASCADE,
  officer_name TEXT,
  slot_time TEXT NOT NULL,
  status TEXT CHECK (status IN ('pending', 'paid', 'completed', 'cancelled')) DEFAULT 'pending',
  fee NUMERIC DEFAULT 0.0,
  payment_ref TEXT,
  prescription_url TEXT,
  notes TEXT,
  crop_image TEXT,
  disease_name TEXT,
  symptoms TEXT,
  severity TEXT,
  treatment TEXT,
  ai_medicine_name TEXT,
  ai_medicine_dosage TEXT,
  fertilizer_needed TEXT,
  confidence_score NUMERIC,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Prescriptions Table
CREATE TABLE IF NOT EXISTS agri_prescriptions (
  id TEXT PRIMARY KEY,
  consultation_id TEXT REFERENCES agri_consultations(id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  product_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Market Prices Table
CREATE TABLE IF NOT EXISTS agri_market_prices (
  id TEXT PRIMARY KEY,
  crop_name TEXT NOT NULL,
  market_name TEXT NOT NULL,
  district TEXT NOT NULL,
  price_per_kg NUMERIC NOT NULL,
  date TIMESTAMPTZ DEFAULT NOW(),
  source TEXT NOT NULL
);

-- Market Price History Table
-- Every admin price edit appends a row here, so the farmer-facing trend chart
-- reflects real recorded prices instead of a hardcoded curve.
CREATE TABLE IF NOT EXISTS agri_price_history (
  id TEXT PRIMARY KEY,
  price_id TEXT REFERENCES agri_market_prices(id) ON DELETE CASCADE,
  crop_name TEXT NOT NULL,
  district TEXT NOT NULL,
  price_per_kg NUMERIC NOT NULL,
  recorded_at TIMESTAMPTZ DEFAULT NOW()
);

-- Chat Sessions Table
CREATE TABLE IF NOT EXISTS agri_chat_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES agri_users(id) ON DELETE CASCADE,
  messages JSONB DEFAULT '[]'::jsonb,
  crop_context TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. DISABLE Row-Level Security (RLS)
-- Disabling RLS allows the anonymous frontend API client to read and write records 
-- for the demonstration without requiring complex authentication logic.
ALTER TABLE agri_users DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_officer_profiles DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_diagnoses DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_consultations DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_prescriptions DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_market_prices DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_price_history DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_chat_sessions DISABLE ROW LEVEL SECURITY;

-- 4. SEED initial demo data

-- Seed Users (Farmer, Officers, and Admin)
INSERT INTO agri_users (id, phone, name, role, district, crop_types, avatar_url, created_at)
VALUES 
  ('farmer-123', '01711111111', 'আব্দুর রহমান', 'farmer', 'বগুড়া', ARRAY['ধান', 'আলু'], 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=150', NOW()),
  ('officer-456', '01722222222', 'কৃষিবিদ রফিকুল ইসলাম', 'officer', 'ঢাকা', ARRAY['ধান', 'গম'], 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150', NOW()),
  ('officer-789', '01722222223', 'কৃষিবিদ সালমা আক্তার', 'officer', 'বগুড়া', ARRAY['সবজি', 'আলু'], 'https://images.unsplash.com/photo-1580894732444-8fecef2271ff?w=150', NOW()),
  ('admin-999', '01733333333', 'সোহেল রানা', 'admin', 'ঢাকা', ARRAY[]::TEXT[], '', NOW())
ON CONFLICT (id) DO UPDATE 
SET phone = EXCLUDED.phone, name = EXCLUDED.name, role = EXCLUDED.role, district = EXCLUDED.district, crop_types = EXCLUDED.crop_types, avatar_url = EXCLUDED.avatar_url;

-- Seed Officer Profiles
INSERT INTO agri_officer_profiles (id, user_id, name, bio, specialties, district, fee_per_session, rating, total_sessions, verified, available_slots)
VALUES 
  ('profile-456', 'officer-456', 'কৃষিবিদ রফিকুল ইসলাম', '১৫ বছরের অভিজ্ঞ ধান ও গম চাষ বিষয়ক গবেষক। শেরেবাংলা কৃষি বিশ্ববিদ্যালয়।', ARRAY['ধান', 'গম'], 'ঢাকা', 100, 4.8, 24, TRUE, ARRAY['০৯:০০ AM', '১১:০০ AM', '০৩:০০ PM', '০৫:০০ PM']),
  ('profile-789', 'officer-789', 'কৃষিবিদ সালমা আক্তার', 'সবজি চাষ ও জৈব সার প্রয়োগ বিশেষজ্ঞ। বাংলাদেশ কৃষি গবেষণা ইনস্টিটিউট।', ARRAY['সবজি', 'আলু', 'টমেটো'], 'বগুড়া', 150, 4.9, 42, TRUE, ARRAY['১০:০০ AM', '১২:০০ PM', '০২:০০ PM', '০৪:০০ PM'])
ON CONFLICT (id) DO UPDATE 
SET bio = EXCLUDED.bio, specialties = EXCLUDED.specialties, fee_per_session = EXCLUDED.fee_per_session, rating = EXCLUDED.rating, total_sessions = EXCLUDED.total_sessions, verified = EXCLUDED.verified, available_slots = EXCLUDED.available_slots;

-- Seed Market Prices
INSERT INTO agri_market_prices (id, crop_name, market_name, district, price_per_kg, date, source)
VALUES 
  ('p1', 'ধান', 'ঢাকা (কারওয়ান বাজার)', 'ঢাকা', 32.50, NOW(), 'কৃষি বিপণন অধিদপ্তর'),
  ('p2', 'ধান', 'বগুড়া হাট', 'বগুড়া', 29.50, NOW(), 'স্থানীয় বাজার'),
  ('p3', 'আলু', 'মুন্সিগঞ্জ বাজার', 'মুন্সিগঞ্জ', 28.00, NOW(), 'কৃষি বিপণন অধিদপ্তর'),
  ('p4', 'আলু', 'ঢাকা বাজার', 'ঢাকা', 35.00, NOW(), 'স্থানীয় বাজার'),
  ('p5', 'পেঁয়াজ', 'পাবনা বাজার', 'পাবনা', 55.00, NOW(), 'কৃষি বিপণন অধিদপ্তর'),
  ('p6', 'টমেটো', 'ঢাকা বাজার', 'ঢাকা', 45.00, NOW(), 'স্থানীয় বাজার')
ON CONFLICT (id) DO UPDATE 
SET price_per_kg = EXCLUDED.price_per_kg, date = EXCLUDED.date;

-- Seed Price History (six backdated monthly points per market row)
INSERT INTO agri_price_history (id, price_id, crop_name, district, price_per_kg, recorded_at)
VALUES 
  ('h-p1-1', 'p1', 'ধান', 'ঢাকা', 28.93, NOW() - INTERVAL '5 months'),
  ('h-p1-2', 'p1', 'ধান', 'ঢাকা', 29.74, NOW() - INTERVAL '4 months'),
  ('h-p1-3', 'p1', 'ধান', 'ঢাকা', 29.25, NOW() - INTERVAL '3 months'),
  ('h-p1-4', 'p1', 'ধান', 'ঢাকা', 30.55, NOW() - INTERVAL '2 months'),
  ('h-p1-5', 'p1', 'ধান', 'ঢাকা', 31.75, NOW() - INTERVAL '1 months'),
  ('h-p1-6', 'p1', 'ধান', 'ঢাকা', 32.50, NOW() - INTERVAL '0 months'),
  ('h-p2-1', 'p2', 'ধান', 'বগুড়া', 26.55, NOW() - INTERVAL '5 months'),
  ('h-p2-2', 'p2', 'ধান', 'বগুড়া', 27.26, NOW() - INTERVAL '4 months'),
  ('h-p2-3', 'p2', 'ধান', 'বগুড়া', 26.76, NOW() - INTERVAL '3 months'),
  ('h-p2-4', 'p2', 'ধান', 'বগুড়া', 28.00, NOW() - INTERVAL '2 months'),
  ('h-p2-5', 'p2', 'ধান', 'বগুড়া', 29.00, NOW() - INTERVAL '1 months'),
  ('h-p2-6', 'p2', 'ধান', 'বগুড়া', 29.50, NOW() - INTERVAL '0 months'),
  ('h-p3-1', 'p3', 'আলু', 'মুন্সিগঞ্জ', 22.01, NOW() - INTERVAL '5 months'),
  ('h-p3-2', 'p3', 'আলু', 'মুন্সিগঞ্জ', 20.50, NOW() - INTERVAL '4 months'),
  ('h-p3-3', 'p3', 'আলু', 'মুন্সিগঞ্জ', 23.49, NOW() - INTERVAL '3 months'),
  ('h-p3-4', 'p3', 'আলু', 'মুন্সিগঞ্জ', 25.00, NOW() - INTERVAL '2 months'),
  ('h-p3-5', 'p3', 'আলু', 'মুন্সিগঞ্জ', 26.99, NOW() - INTERVAL '1 months'),
  ('h-p3-6', 'p3', 'আলু', 'মুন্সিগঞ্জ', 28.00, NOW() - INTERVAL '0 months'),
  ('h-p4-1', 'p4', 'আলু', 'ঢাকা', 26.00, NOW() - INTERVAL '5 months'),
  ('h-p4-2', 'p4', 'আলু', 'ঢাকা', 24.99, NOW() - INTERVAL '4 months'),
  ('h-p4-3', 'p4', 'আলু', 'ঢাকা', 28.00, NOW() - INTERVAL '3 months'),
  ('h-p4-4', 'p4', 'আলু', 'ঢাকা', 31.01, NOW() - INTERVAL '2 months'),
  ('h-p4-5', 'p4', 'আলু', 'ঢাকা', 33.49, NOW() - INTERVAL '1 months'),
  ('h-p4-6', 'p4', 'আলু', 'ঢাকা', 35.00, NOW() - INTERVAL '0 months'),
  ('h-p5-1', 'p5', 'পেঁয়াজ', 'পাবনা', 42.02, NOW() - INTERVAL '5 months'),
  ('h-p5-2', 'p5', 'পেঁয়াজ', 'পাবনা', 45.48, NOW() - INTERVAL '4 months'),
  ('h-p5-3', 'p5', 'পেঁয়াজ', 'পাবনা', 44.00, NOW() - INTERVAL '3 months'),
  ('h-p5-4', 'p5', 'পেঁয়াজ', 'পাবনা', 49.01, NOW() - INTERVAL '2 months'),
  ('h-p5-5', 'p5', 'পেঁয়াজ', 'পাবনা', 52.52, NOW() - INTERVAL '1 months'),
  ('h-p5-6', 'p5', 'পেঁয়াজ', 'পাবনা', 55.00, NOW() - INTERVAL '0 months'),
  ('h-p6-1', 'p6', 'টমেটো', 'ঢাকা', 52.02, NOW() - INTERVAL '5 months'),
  ('h-p6-2', 'p6', 'টমেটো', 'ঢাকা', 48.02, NOW() - INTERVAL '4 months'),
  ('h-p6-3', 'p6', 'টমেটো', 'ঢাকা', 44.51, NOW() - INTERVAL '3 months'),
  ('h-p6-4', 'p6', 'টমেটো', 'ঢাকা', 41.00, NOW() - INTERVAL '2 months'),
  ('h-p6-5', 'p6', 'টমেটো', 'ঢাকা', 43.02, NOW() - INTERVAL '1 months'),
  ('h-p6-6', 'p6', 'টমেটো', 'ঢাকা', 45.00, NOW() - INTERVAL '0 months')
ON CONFLICT (id) DO NOTHING;


-- =========================================================================
-- 5. SEED STORE SCHEMA ADDITIONS
-- =========================================================================

-- Seed Store Products Table
CREATE TABLE IF NOT EXISTS agri_seeds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_en TEXT NOT NULL,
  crop_type TEXT NOT NULL,
  crop_type_en TEXT NOT NULL,
  price NUMERIC NOT NULL,
  germination_rate TEXT NOT NULL,
  purity TEXT NOT NULL,
  description TEXT NOT NULL,
  description_en TEXT NOT NULL,
  image_url TEXT,
  availability TEXT CHECK (availability IN ('in_stock', 'out_of_stock')) DEFAULT 'in_stock'
);

-- Seed Store Orders Table
CREATE TABLE IF NOT EXISTS agri_seed_orders (
  id TEXT PRIMARY KEY,
  farmer_id TEXT REFERENCES agri_users(id) ON DELETE CASCADE,
  farmer_name TEXT NOT NULL,
  farmer_phone TEXT NOT NULL,
  items JSONB DEFAULT '[]'::jsonb,
  total_amount NUMERIC NOT NULL,
  shipping_address TEXT NOT NULL,
  payment_method TEXT CHECK (payment_method IN ('cod', 'bkash')) NOT NULL,
  bkash_number TEXT,
  transaction_id TEXT,
  status TEXT CHECK (status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled')) DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Disable Row-Level Security for ease of demonstration
ALTER TABLE agri_seeds DISABLE ROW LEVEL SECURITY;
ALTER TABLE agri_seed_orders DISABLE ROW LEVEL SECURITY;

-- Seed default seeds data
INSERT INTO agri_seeds (id, name, name_en, crop_type, crop_type_en, price, germination_rate, purity, description, description_en, image_url, availability)
VALUES
  ('seed-1', 'ব্রি ধান ২৮ (উন্নত বীজ)', 'BRRI Dhan 28 (Premium)', 'ধান', 'Rice', 120, '৯৮%', '৯৯%', 'লবণাক্ততা সহনশীল ও অধিক ফলনশীল বোরো ধান বীজ। কম সময়ে বেশি ফলন দেয়।', 'Salinity tolerant and high-yielding Boro rice seeds. Produces maximum yield in short duration.', 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=400', 'in_stock'),
  ('seed-2', 'বারি আলু ৭ (ডায়মন্ড)', 'BARI Alu 7 (Diamant)', 'আলু', 'Potato', 80, '৯৫%', '৯৮%', 'লেট ব্লাইট বা ঝলসানো রোগ প্রতিরোধী এবং বাজারে উচ্চ চাহিদা সম্পন্ন আলু বীজ।', 'Late blight resistant and high market demand potato seed tubers.', 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=400', 'in_stock'),
  ('seed-3', 'লাল তীর লাল শাক বীজ', 'Lal Teer Red Amaranth Seeds', 'সবজি', 'Vegetables', 350, '৯০%', '৯৭%', 'দ্রুত বর্ধনশীল ও সুস্বাদু লাল শাক বীজ। বছরের যেকোনো সময় চাষযোগ্য এবং অত্যন্ত পুষ্টিকর।', 'Fast-growing and tasty red amaranth seeds. Suitable for year-round cultivation and highly nutritious.', '/red_amaranth_seeds.png', 'in_stock'),
  ('seed-4', 'বারি টমেটো ১৪ (উন্নত জাত)', 'BARI Tomato 14 (High Quality)', 'সবজি', 'Vegetables', 450, '৯২%', '৯৮%', 'উচ্চ ফলনশীল, সুস্বাদু ও দীর্ঘস্থায়ী টমেটো বীজ। রোগ বালাই সহনশীল জাত।', 'High-yielding, tasty and long shelf-life tomato seeds. Pest and disease resistant variety.', 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=400', 'in_stock'),
  ('seed-5', 'বারি গম ২৮ (উন্নত)', 'BARI Wheat 28 (Premium)', 'গম', 'Wheat', 150, '৯৬%', '৯৯%', 'তাপ সহনশীল ও মরিচা রোগ প্রতিরোধী উন্নত জাতের গম বীজ। মাঠ পর্যায়ে নির্ভরযোগ্য ফসল।', 'Heat-tolerant and rust-resistant high-quality wheat seeds. A reliable crop at the field level.', 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=400', 'in_stock')
ON CONFLICT (id) DO UPDATE 
SET price = EXCLUDED.price;


-- =========================================================================
-- 6. SMART IRRIGATION / IOT SCHEMA ADDITIONS
-- =========================================================================

-- IoT Devices State Table
CREATE TABLE IF NOT EXISTS agri_iot (
  id TEXT PRIMARY KEY,
  moisture NUMERIC DEFAULT 0,
  temperature NUMERIC DEFAULT 0,
  humidity NUMERIC DEFAULT 0,
  pump BOOLEAN DEFAULT FALSE,
  aux BOOLEAN DEFAULT FALSE,
  mode TEXT CHECK (mode IN ('manual', 'auto')) DEFAULT 'manual',
  threshold NUMERIC DEFAULT 30,
  last_seen TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Migration for existing databases
ALTER TABLE agri_iot ADD COLUMN IF NOT EXISTS temperature NUMERIC DEFAULT 0;
ALTER TABLE agri_iot ADD COLUMN IF NOT EXISTS humidity NUMERIC DEFAULT 0;

-- Disable Row-Level Security for ease of demonstration
ALTER TABLE agri_iot DISABLE ROW LEVEL SECURITY;

-- Seed default IoT state
INSERT INTO agri_iot (id, moisture, temperature, humidity, pump, aux, mode, threshold, last_seen)
VALUES ('esp32_01', 45, 24.5, 62, false, false, 'manual', 30, NOW())
ON CONFLICT (id) DO NOTHING;


-- =========================================================================
-- 7. DATABASE INDEXES FOR PERFORMANCE OPTIMIZATION
-- =========================================================================
CREATE INDEX IF NOT EXISTS idx_agri_diagnoses_farmer_id ON agri_diagnoses(farmer_id);
CREATE INDEX IF NOT EXISTS idx_agri_consultations_farmer_id ON agri_consultations(farmer_id);
CREATE INDEX IF NOT EXISTS idx_agri_consultations_officer_id ON agri_consultations(officer_id);
CREATE INDEX IF NOT EXISTS idx_agri_seed_orders_farmer_id ON agri_seed_orders(farmer_id);
CREATE INDEX IF NOT EXISTS idx_agri_chat_sessions_user_id ON agri_chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_agri_prescriptions_consultation_id ON agri_prescriptions(consultation_id);
CREATE INDEX IF NOT EXISTS idx_agri_officer_profiles_user_id ON agri_officer_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_agri_price_history_crop ON agri_price_history(crop_name, district, recorded_at);

-- =========================================================================
-- 8. ROLE GRANTS FOR ANON / PUBLISHABLE API KEY ACCESS
-- =========================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  agri_users,
  agri_officer_profiles,
  agri_diagnoses,
  agri_consultations,
  agri_prescriptions,
  agri_market_prices,
  agri_price_history,
  agri_chat_sessions,
  agri_seeds,
  agri_seed_orders,
  agri_iot
TO anon, authenticated;



