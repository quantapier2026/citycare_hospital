# CityCare Hospital — 2–3 Minute Demo Video Script

1. **Intro (0:00–0:20):** Open `http://localhost:5173`. Highlight the clean navy & white medical UI, hero section, and 24/7 emergency notice.
2. **Doctors & Departments (0:20–0:45):** Navigate to **Departments** and **Doctors**. Filter by Cardiology, show consultation fees and real-time slots.
3. **AI Receptionist Demo (0:45–1:45):** Click the floating **AI Receptionist** button.
   - Ask: *"I need a cardiologist"* → show real doctor card.
   - Click **View Slots** → show real available slots from SQLite.
   - Select a slot, enter demo patient details (`Aarav Sharma, 9876543210, aarav@example.com`), review the **Booking Summary Card**, and click **Confirm Booking**.
   - Show the generated Appointment ID (`CC-YYYYMMDD-XXXX`).
4. **Admin Dashboard & Email Preview (1:45–2:30):** Open `/admin/login`, sign in, show the **Overview** stats, **Appointments** table (with `CHATBOT` source badge), and **Notifications** history showing the HTML confirmation email in dev-preview mode.
5. **Outro (2:30–2:45):** Summarize how this system can be customized for any clinic or hospital.
