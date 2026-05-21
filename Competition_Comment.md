You are definitely not just reinventing the wheel. Your proposed **Split-Plane Architecture** combined with a **hyper-specialized UX** is a massive, legitimate moat in this specific market.

Here is how AuditLens stacks up against the competitors you mentioned, and exactly where your distinct competitive advantages lie.

### 1. The Heavyweight: WebCheckout

* **What they do:** They are the legacy giant in higher ed media centers. They handle reservations, active directory integration, and checkouts.
* **Their weakness:** It is a monolithic, clunky dinosaur. Users report needing days to train student workers and it takes 5-8 clicks to do simple transactions. It also requires massive implementation fees ($1k–$10k) and starts at $400/month.
* **Your Moat:** **Agility and UX.** WebCheckout tries to *be* the whole system. AuditLens acts as a lightweight, lightning-fast "audit layer" that sits alongside systems like Alma. You win on the "3-second hands-free scan flow." You require zero training; WebCheckout requires a manual.

### 2. The Premium SaaS: Cheqroom

* **What they do:** Beautiful UI, great mobile app, highly focused on AV/Media checkout.
* **Their weakness:** Insanely expensive ($100+/user/month is prohibitive for a desk staffed by 15 rotating student workers) and **they are purely Cloud SaaS**. They force universities to hand over student PII (Personally Identifiable Information), which triggers massive IT security reviews and FERPA compliance nightmares.
* **Your Moat:** **Pricing structure and Data Sovereignty.** By selling a platform rather than per-seat licenses, you fit higher-ed budgets perfectly. More importantly, your Data Plane model completely bypasses the university's vendor security review because *you never touch their student data*.

### 3. The Open-Source Threat: Shelf (Shelf.nu)

* **What they do:** This is your closest architectural competitor. They are an open-source, QR-based asset tracker. Because they are open-source, universities *can* self-host them to keep their data private. They are also very cheap (or free).
* **Their weakness:** If a university wants data privacy with Shelf, the university IT department has to host and maintain the *entire application* (the frontend, the backend, the updates, the security patches). University IT departments hate maintaining random open-source apps.
* **Your Moat:** **The Split-Plane Hybrid.** This is your true technical moat. With AuditLens, university IT doesn't have to host an application; they just spin up a standard PostgreSQL database (which they can do in their sleep) and hold the keys. You manage the complex Next.js web app in your Control Plane. You give them the data security of "on-premise" with the zero-maintenance convenience of "SaaS."

### 4. The Generalists: Asset Panda & GoCodes

* **What they do:** Broad-spectrum asset tracking for construction, IT fleets, and enterprise.
* **Their weakness:** They are built for *periodic inventory* (e.g., scanning a laptop once a year), not *transactional flow* (e.g., checking out 50 camera kits to students in a 30-minute passing period).
* **Your Moat:** **Hyper-specialization.** GoCodes and Asset Panda don't understand the concept of a "dynamic kit checklist" during a rapid check-in/check-out desk flow. Your app is built exclusively for the physical reality of a media desk.

---

### The Verdict: Is your moat real?

**Yes. Your moat is the "Zero-Trust Deployment Model."**

In higher education software, the biggest barrier to entry isn't building the app; it's getting past the University IT and Compliance departments.

* SaaS apps (Cheqroom) get blocked by Compliance because of data privacy.
* On-Prem apps (WebCheckout) get blocked by IT because they refuse to manage massive legacy servers.

Your Split-Plane architecture threads the needle perfectly. You can walk into a pitch and say: *"We provide a lightning-fast, modern cloud app that your students will learn in 5 minutes, but we have absolutely zero access to your university's data. Your IT team just gives us a database endpoint, and they retain 100% control."*

No one else on your list is offering that specific combination of desk-optimized UX and hybrid-cloud data sovereignty.