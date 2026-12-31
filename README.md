# PaperLink AI

### Less Noise. More Learning.

An AI-powered collaborative academic workspace that transforms cluttered student group conversations into organized, intelligent learning environments.

**Developed for WEB WORKS 2026 Hackathon | LICET**

---

## Problem Statement

Students frequently rely on conventional messaging platforms to share academic materials, discuss doubts and communicate with classmates. However, academic information often gets buried under casual conversations, making it difficult to retrieve important resources and reliable answers.

PaperLink AI addresses this problem by combining intelligent communication, academic resource management and evidence-grounded artificial intelligence within a unified platform.

## Proposed Solution

PaperLink AI provides dedicated collaborative workspaces where students can communicate, share academic materials and receive AI-generated answers grounded in their uploaded study documents.

## Core Innovations

### 1. AI-Powered Message Segregation

- Automatically distinguishes academic and social conversations.
- Uses Google Gemini for contextual message classification.
- Separates study discussions from casual communication.
- Requests user confirmation for ambiguous messages.
- Supports manual message routing.

### 2. Evidence-Grounded Academic AI

- Implements Retrieval-Augmented Generation (RAG).
- Retrieves relevant information from uploaded academic PDFs.
- Generates context-aware answers using Gemini.
- Provides page-level citations and supporting excerpts.
- Detects insufficient supporting evidence to reduce unsupported answers.
- Maintains workspace and subject-level context isolation.

## Additional Features

- User registration and authentication.
- Collaborative academic workspaces.
- Subject-specific channels.
- Shared PDF material library.
- Automatic document indexing.
- Multi-user messaging.
- Persistent local data storage.
- Responsive frontend interface.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Python, FastAPI |
| Database | SQLite |
| Vector Database | ChromaDB |
| AI Integration | Google Gemini |
| AI Architecture | Retrieval-Augmented Generation |
| Version Control | Git and GitHub |
| Frontend Hosting | Vercel |
| Demonstration Hosting | Cloudflare Tunnel |

## System Architecture

```text
                  Students
                     |
              React Frontend
                     |
                FastAPI Backend
                     |
      +--------------+--------------+
      |              |              |
    SQLite       AI Classifier    PDF Processing
      |              |              |
  Workspaces      Gemini         ChromaDB
  Messages                         |
  Users                       RAG Retrieval
                                   |
                                 Gemini
                                   |
                           Grounded Answers
                             with Citations
```

## Project Structure

```text
paperlink-ai/
├── backend/
│   ├── ai_service/
│   ├── main.py
│   ├── schemas.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Installation and Setup

### Prerequisites

- Python
- Node.js and npm
- Git
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone -b integration-p3 https://github.com/kshack-ori/paperlink-ai
