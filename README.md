
<!-- ====================================================== -->
<!--                  DUGOUT ARENA README                   -->
<!-- ====================================================== -->

<div align="center">

<img src="public/dugout-arena-banner.png" width="100%" alt="Dugout Arena Banner"/>

<br/>

# 🏏 DUGOUT ARENA

### THE CRICKET AUCTION ARENA

<img src="https://readme-typing-svg.demolab.com?font=Space+Grotesk&weight=600&size=23&duration=3000&pause=1000&color=C8FF00&center=true&vCenter=true&width=700&lines=Build+your+dynasty+under+the+hammer.;Create.+Bid.+Compete.;Your+franchise.+Your+strategy.+Your+arena." alt="Typing SVG"/>

**A modern multiplayer cricket auction simulation platform.**

Create auction rooms, manage franchises, compete in real-time bidding and build your dream cricket squad.

<br/>

<a href="YOUR_LIVE_DEMO_URL">
<img src="https://img.shields.io/badge/🌐_LIVE_DEMO-C8FF00?style=for-the-badge&labelColor=111111" />
</a>
<a href="YOUR_GITHUB_REPOSITORY_URL">
<img src="https://img.shields.io/badge/GITHUB-181717?style=for-the-badge&logo=github&logoColor=white" />
</a>
<a href="YOUR_GITHUB_REPOSITORY_URL/issues">
<img src="https://img.shields.io/badge/REPORT_A_BUG-8B5CF6?style=for-the-badge&logo=github&logoColor=white" />
</a>

<br/><br/>

![Open Source](https://img.shields.io/badge/Open%20Source-Community%20Driven-8B5CF6?style=flat-square)
![Next.js](https://img.shields.io/badge/Next.js-Framework-black?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-Enabled-3178C6?style=flat-square&logo=typescript)
![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)

</div>

---

## ⚡ About Dugout Arena

**Dugout Arena** brings the excitement of professional cricket franchise auctions into an interactive multiplayer experience.

Create your own auction room, invite friends, select your franchise, manage your purse and compete to build the ultimate cricket squad.

Every bid matters. Every decision counts. Only one franchise can dominate the auction.

> Build your dynasty. Own the auction. Rule the arena.

---

## ✨ Key Features

<table>
<tr>
<td width="50%">

### ⚡ Real-Time Auctions

Live multiplayer bidding with server-verified actions and synchronized updates.

</td>
<td width="50%">

### 🏟️ Multiplayer Rooms

Create private or public auction rooms and compete with friends.

</td>
</tr>
<tr>
<td width="50%">

### 🏆 Multiple Auction Formats

Experience Mega and Mini auction formats with configurable rules.

</td>
<td width="50%">

### 👥 Franchise Management

Manage squads, player acquisitions, overseas limits and team composition.

</td>
</tr>
<tr>
<td width="50%">

### 💰 Purse Management

Track franchise budgets, spending and remaining purse.

</td>
<td width="50%">

### 🎯 Automatic Player Selection

Randomized player selection within sequential auction sets.

</td>
</tr>
<tr>
<td width="50%">

### 📊 Auction Analytics

Explore completed auctions, player outcomes and franchise statistics.

</td>
<td width="50%">

### 🎬 Auction History

Review historical auction events and bidding activity where supported.

</td>
</tr>
</table>

---

## 🎮 How It Works

<div align="center">

| 01 | 02 | 03 |
|:---:|:---:|:---:|
| 🏟️ | 👥 | 🔨 |
| **Create a Room** | **Choose a Franchise** | **Start Bidding** |
| Set up your auction | Join your team | Build your dream squad |

</div>

1. Create an auction room.
2. Share the room code with friends.
3. Choose an available franchise.
4. Participate in automatic player selection.
5. Compete through live bidding.
6. Manage your purse and squad.
7. Complete the auction and explore results.

---

## 🖥️ Application Preview

<div align="center">

### Homepage

<img src="public/screenshots/homepage.png" width="100%" alt="Dugout Arena Homepage"/>

<br/><br/>

### Live Auction

<img src="public/screenshots/auction-room.png" width="100%" alt="Live Auction Interface"/>

<br/><br/>

### Player Catalogue

<img src="public/screenshots/player-catalogue.png" width="100%" alt="Player Catalogue"/>

<br/><br/>

### Auction Results

<img src="public/screenshots/results.png" width="100%" alt="Auction Results"/>

</div>

---

## 🛠️ Technology Stack

<div align="center">

### Frontend

<img src="https://skillicons.dev/icons?i=nextjs,typescript,tailwind,react" />

### Backend & Real-Time

<img src="https://skillicons.dev/icons?i=nodejs,express,socketio" />

### Database & ORM

<img src="https://skillicons.dev/icons?i=sqlite,prisma" />

### Development Tools

<img src="https://skillicons.dev/icons?i=git,github,vscode" />

</div>

---

## 🏗️ Project Architecture

The application is organized into frontend, auction engine, shared logic and database layers.

```text
Dugout-Arena/
│
├── src/
│   ├── app/
│   ├── components/
│   ├── lib/
│   └── ...
│
├── mini-services/
│   └── auction-engine/
│
├── prisma/
│   └── schema.prisma
│
├── public/
│   ├── screenshots/
│   └── ...
│
├── package.json
├── package-lock.json
├── tsconfig.json
└── README.md
```

*Adjust this tree to match the actual repository structure.*

---

## 🚀 Getting Started

Follow these steps to run Dugout Arena locally.

### Prerequisites

- Node.js
- npm
- Git

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Navigate to the project

```bash
cd Dugout-Arena
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create the required environment files using the project's `.env.example` or existing configuration documentation.

Never commit private API keys, passwords, tokens or database credentials.

### 5. Start the application

```bash
npm run dev
```

Open your browser:

```text
http://localhost:3000
```

**Note:** The auction engine may require a separate startup command. Check the actual scripts in the repository before starting it.

---

## 📌 Roadmap

- [x] Initial application and branding.
- [x] Mega and Mini auction concepts.
- [x] Multiplayer auction architecture.
- [ ] Expanded historical IPL player database.
- [ ] Enhanced auction analytics.
- [ ] Improved auction replay experience.
- [ ] Additional auction configurations.
- [ ] Further multiplayer enhancements.
- [ ] Performance and accessibility improvements.

---

## 🤝 Contributing

Contributions, ideas and feedback are welcome!

1. Fork this repository.
2. Create a new feature branch.
3. Make your changes.
4. Test your implementation.
5. Submit a pull request.

```bash
git checkout -b feature/your-feature

git add .

git commit -m "feat: add your feature"

git push origin feature/your-feature
```

---

## 🌟 Support the Project

If you like Dugout Arena:

- ⭐ Star this repository.
- 🍴 Fork the project.
- 🐛 Report bugs.
- 💡 Suggest new features.
- 🤝 Contribute improvements.

Every contribution helps the project grow!

---

## ⚖️ Disclaimer

Dugout Arena is an independent cricket auction simulation project created for entertainment and educational purposes.

It is not affiliated with, endorsed by, or associated with the IPL, BCCI or any official cricket franchise.

---

<div align="center">

## 🏏 DUGOUT ARENA

### BUILD YOUR DYNASTY UNDER THE HAMMER.

**CREATE. COMPETE. CONQUER.**

<br/>

Made with ❤️ by **Kishore Kumar J**

<br/>

⭐ **If you enjoyed this project, give it a star!** ⭐

</div>
