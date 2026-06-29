# Habit Tracker App Specification

## 1. Project Overview

**Project Name:** HabitFlow - Social Habit Tracker

**Project Type:** Full-stack Web Application (Vercel Deployable)

**Core Functionality:** A habit tracking application that allows users to create, track, and manage daily habits with social features that enable users to add friends, view their progress, and stay motivated together.

**Target Users:** Individuals looking to build positive habits with accountability from friends.

---

## 2. UI/UX Specification

### Layout Structure

**Pages:**
1. **Landing/Login Page** - Hero section, login/signup forms
2. **Dashboard** - Main view with habit list and progress
3. **Friends Page** - Friend management and activity feed
4. **Profile Page** - User settings and stats

**Responsive Breakpoints:**
- Mobile: < 768px
- Tablet: 768px - 1024px
- Desktop: > 1024px

### Visual Design

**Color Palette:**
- Primary: `#6366F1` (Indigo)
- Primary Dark: `#4F46E5`
- Secondary: `#10B981` (Emerald)
- Accent: `#F59E0B` (Amber)
- Background: `#0F172A` (Slate 900)
- Surface: `#1E293B` (Slate 800)
- Surface Light: `#334155` (Slate 700)
- Text Primary: `#F8FAFC` (Slate 50)
- Text Secondary: `#94A3B8` (Slate 400)
- Error: `#EF4444` (Red)
- Success: `#22C55E` (Green)

**Typography:**
- Font Family: "Inter", system-ui, sans-serif
- Headings: 
  - H1: 2.5rem (40px), font-weight: 700
  - H2: 2rem (32px), font-weight: 600
  - H3: 1.5rem (24px), font-weight: 600
- Body: 1rem (16px), font-weight: 400
- Small: 0.875rem (14px), font-weight: 400

**Spacing System:**
- Base unit: 4px
- xs: 4px, sm: 8px, md: 16px, lg: 24px, xl: 32px, 2xl: 48px

**Visual Effects:**
- Border radius: 8px (cards), 12px (buttons), 9999px (pills)
- Box shadows: `0 4px 6px -1px rgba(0, 0, 0, 0.1)`
- Transitions: 200ms ease-in-out
- Hover effects: scale(1.02) on cards, brightness increase on buttons

### Components

**1. Navigation Bar**
- Logo on left
- Navigation links: Dashboard, Friends, Profile
- User avatar with dropdown on right
- Mobile: Hamburger menu

**2. Habit Card**
- Habit name and icon
- Progress bar (streak visualization)
- Check-in button
- Streak count badge
- States: default, completed, missed

**3. Add Habit Modal**
- Input for habit name
- Icon selector
- Frequency selector (daily, weekly)
- Color picker
- Save/Cancel buttons

**4. Friend Card**
- Avatar
- Username
- Current streak display
- Add/Remove friend button

**5. Activity Feed Item**
- Friend avatar and name
- Action description (e.g., "completed Morning Run")
- Timestamp
- Streak update

**6. Progress Chart**
- Weekly/Monthly view toggle
- Bar chart showing completion rate
- Stats summary

---

## 3. Functionality Specification

### Core Features

**Authentication:**
- Email/password signup and login
- Session management with JWT
- Protected routes

**Habit Management:**
- Create new habit (name, icon, color, frequency)
- Edit existing habits
- Delete habits
- Mark habit as complete for the day
- View habit history
- Track streaks (consecutive days)

**Friends System:**
- Search for users by username
- Send friend requests
- Accept/reject friend requests
- View friends list
- Remove friends
- View friends' public habit progress
- Activity feed showing friends' completions

**Dashboard:**
- Today's habits overview
- Weekly progress chart
- Current streaks display
- Recent activity

**Profile:**
- View/edit profile information
- View statistics (total habits, completion rate, longest streak)
- Account settings

### User Interactions and Flows

**Onboarding Flow:**
1. User lands on login page
2. Signs up with email/password
3. Redirected to dashboard (empty state)
4. Prompted to create first habit

**Daily Habit Flow:**
1. User opens app
2. Sees today's habits
3. Clicks check button to complete habit
4. Sees streak update
5. Friends see the activity in feed

**Friend Addition Flow:**
1. User navigates to Friends page
2. Searches for user by username
3. Sends friend request
4. Other user receives notification
5. Other user accepts request
6. Both users can see each other's progress

### Data Handling

**Database Schema (Prisma/SQLite for local, PostgreSQL for production):**

```prisma
model User {
  id            String    @id @default(cuid())
  email         String    @unique
  username      String    @unique
  password      String
  avatar        String?
  createdAt     DateTime  @default(now())
  habits        Habit[]
  completions   HabitCompletion[]
  friends       Friend[]  @relation("userFriends")
  friendOf      Friend[]  @relation("friendOf")
  activities    Activity[]
}

model Habit {
  id            String    @id @default(cuid())
  name          String
  icon          String
  color         String
  frequency     String    @default("daily")
  userId        String
  user          User      @relation(fields: [userId], references: [id])
  completions   HabitCompletion[]
  createdAt     DateTime  @default(now())
}

model HabitCompletion {
  id            String    @id @default(cuid())
  habitId       String
  habit         Habit     @relation(fields: [habitId], references: [id])
  userId        String
  user          User      @relation(fields: [userId], references: [id])
  completedAt   DateTime  @default(now())
  date          String    // YYYY-MM-DD format for easy querying
}

model Friend {
  id            String    @id @default(cuid())
  userId        String
  user          User      @relation("userFriends", fields: [userId], references: [id])
  friendId      String
  friend        User      @relation("friendOf", fields: [friendId], references: [id])
  status        String    @default("pending") // pending, accepted
  createdAt     DateTime  @default(now())
}

model Activity {
  id            String    @id @default(cuid())
  userId        String
  user          User      @relation(fields: [userId], references: [id])
  type          String    // habit_completed, streak_milestone, etc.
  description   String
  habitId       String?
  createdAt     DateTime  @default(now())
}
```

### Edge Cases

- Empty states for no habits, no friends
- Handling duplicate friend requests
- Timezone handling for habit completions
- Offline support (basic)
- Rate limiting on API calls

---

## 4. Technical Architecture

### Frontend
- React 18 with Vite
- React Router for navigation
- Tailwind CSS for styling
- Zustand for state management
- React Query for data fetching

### Backend (Vercel Serverless)
- Vercel API Routes (Next.js API routes style)
- Prisma ORM
- JWT authentication
- SQLite (dev) / PostgreSQL (prod)

### Project Structure
```
habit-tracker/
├── api/                    # Vercel API routes
│   ├── auth/
│   │   ├── login.ts
│   │   ├── signup.ts
│   │   └── me.ts
│   ├── habits/
│   │   ├── index.ts
│   │   ├── [id].ts
│   │   └── complete.ts
│   └── friends/
│       ├── index.ts
│       ├── [id].ts
│       └── accept.ts
├── prisma/
│   └── schema.prisma
├── src/                    # React frontend
│   ├── components/
│   ├── pages/
│   ├── hooks/
│   ├── stores/
│   └── utils/
├── public/
├── vercel.json
└── package.json
```

---

## 5. Acceptance Criteria

### Visual Checkpoints
- [ ] Dark theme with indigo/emerald accent colors applied consistently
- [ ] Responsive layout works on mobile, tablet, and desktop
- [ ] Smooth transitions and hover effects on interactive elements
- [ ] Progress bars and charts render correctly
- [ ] Empty states display appropriate messages

### Functional Checkpoints
- [ ] User can sign up and log in
- [ ] User can create, edit, and delete habits
- [ ] User can mark habits as complete
- [ ] Streaks calculate correctly
- [ ] User can search and add friends
- [ ] Friend requests can be accepted/rejected
- [ ] Activity feed shows friends' actions
- [ ] Dashboard shows today's habits and progress
- [ ] App deploys successfully to Vercel

### Performance Checkpoints
- [ ] Initial page load < 3 seconds
- [ ] API responses < 500ms
- [ ] Smooth animations (60fps)