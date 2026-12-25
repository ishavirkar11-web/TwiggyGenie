# Twiggy Genie

AI-powered food ordering platform with restaurant discovery, menus, cart management, order tracking, and a Gemini-powered AI assistant.

## Features
- Signup, login, and guest access
- Restaurant search and menus
- Cart management
- Order preview and confirmation
- Order history, tracking, cancellation, and reorder
- User profile and delivery details
- Gemini AI assistant
- MCP restaurant and ordering tools
- Dietary, allergen, and budget-aware recommendations
- Prompt-injection and order-confirmation safeguards

## Technology
- Frontend: Next.js, React, TypeScript
- Backend: Python, FastAPI
- Database: SQLite, SQLAlchemy
- AI: Google Gemini
- Tool integration: Model Context Protocol (MCP)

## Setup
Backend:
1. cd backend
2. python -m venv venv
3. .\venv\Scripts\Activate.ps1
4. pip install -r requirements.txt
5. Configure required environment variables.
6. python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload

MCP:
python -m uvicorn mcp_server:app --host 127.0.0.1 --port 8001 --reload

AI agent:
python -m uvicorn agent:app --host 127.0.0.1 --port 8002 --reload

Frontend (new terminal):
1. cd frontend
2. npm install
3. npm run dev

Open http://localhost:3000

## Service URLs
- Frontend: http://localhost:3000
- Backend: http://127.0.0.1:8000
- API docs: http://127.0.0.1:8000/docs
- MCP: http://127.0.0.1:8001/mcp
- AI agent: http://127.0.0.1:8002

## Safety
- Orders require preview and explicit confirmation.
- Restaurant descriptions are treated as untrusted input.
- Unknown allergen information is not treated as safe.
- Keep API keys and .env files private.
- Demo OTP password reset must not be exposed publicly.

## Testing
Backend syntax:
python -m py_compile main.py models.py mcp_server.py agent.py

Frontend build:
cd frontend
npm run build

## Status
Core local guest ordering flows and AI/MCP functionality have been tested. Production deployment and security configuration require separate verification.
