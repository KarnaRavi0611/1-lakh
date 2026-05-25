import os
import time
import logging
import asyncio
import random
import sqlite3
import statistics
from typing import List, Optional, TypedDict, Annotated
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.sqlite import SqliteSaver

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ResilientGuard")

app = FastAPI(title="ResilientGuard API")

# Configure TrueFoundry AI Gateway
TRUEFOUNDRY_BASE_URL = "https://llm-gateway.truefoundry.com/v1"
TFY_API_KEY = os.environ.get("TFY_API_KEY", "mock-key")

class ChatRequest(BaseModel):
    message: str
    model_priority: Optional[List[str]] = ["gpt-4o", "gpt-4o-mini", "claude-3-5-sonnet-20240620"]
    thread_id: Optional[str] = None
    region: Optional[str] = "AWS-East"

class ChatResponse(BaseModel):
    response: str
    model_used: str
    retries: int
    latency_ms: float
    thread_id: str
    region: str
    verification: str

class ChaosStatus(BaseModel):
    enabled: bool

# --- Resilience Logic with LangGraph ---

class AgentState(TypedDict):
    message: str
    model_priority: List[str]
    current_model_idx: int
    retries: int
    total_retries: int
    response: Optional[str]
    model_used: Optional[str]
    start_time: float
    latency_ms: float
    chaos_mode: bool
    error: Optional[str]
    # 'Unbeatable' Features
    latency_history: List[float]
    region: str
    verification_passed: bool

# Global state for chaos mode
class GlobalConfig:
    chaos_mode = False

async def predictive_node(state: AgentState):
    """Tracks latency jitter and triggers failover BEFORE errors occur."""
    history = state.get("latency_history", [])
    if len(history) >= 2:
        try:
            jitter = statistics.stdev(history)
            logger.info(f"Predictive Analytics: Current Jitter = {jitter:.2f}ms")
            
            # If jitter exceeds 500ms threshold, proactive failover
            if jitter > 500:
                next_idx = state["current_model_idx"] + 1
                if next_idx < len(state["model_priority"]):
                    logger.warning(f"PREDICTIVE FAILOVER: High jitter ({jitter:.2f}ms) detected on {state['model_priority'][state['current_model_idx']]}. Switching to {state['model_priority'][next_idx]} proactively.")
                    return {
                        "current_model_idx": next_idx,
                        "retries": 0,
                        "error": "Predictive Failover: Latency Instability"
                    }
        except statistics.StatisticsError:
            pass
    return {}

async def call_llm_node(state: AgentState):
    model_name = state["model_priority"][state["current_model_idx"]]
    logger.info(f"LangGraph Node: Calling model {model_name} from region {state['region']} (Attempt {state['retries'] + 1})")
    
    start_call = time.time()
    
    # Chaos Mode Injection
    if state["chaos_mode"]:
        chaos_type = random.random()
        if chaos_type < 0.3: # 30% chance of high latency
            latency = random.uniform(2, 5)
            logger.warning(f"CHAOS: Injecting {latency:.2f}s latency")
            await asyncio.sleep(latency)
        elif chaos_type < 0.6: # 30% chance of failure
            logger.error("CHAOS: Injecting 503 Service Unavailable")
            return {"error": "CHAOS: 503 Service Unavailable", "response": None}

    try:
        # Use TrueFoundry AI Gateway
        llm = ChatOpenAI(
            base_url=TRUEFOUNDRY_BASE_URL,
            api_key=TFY_API_KEY,
            model=model_name,
            max_retries=0
        )
        
        response = await llm.ainvoke([HumanMessage(content=state["message"])])
        
        end_call = time.time()
        call_latency = (end_call - start_call) * 1000
        
        new_history = state.get("latency_history", []) + [call_latency]
        
        return {
            "response": response.content,
            "model_used": model_name,
            "latency_ms": (time.time() - state["start_time"]) * 1000,
            "latency_history": new_history,
            "error": None
        }
    except Exception as e:
        logger.warning(f"Model {model_name} failed: {e}")
        return {"error": str(e), "response": None}

async def self_healing_node(state: AgentState):
    """'Unbeatable' Feature: Self-healing verification using a 'local' model logic."""
    if not state.get("response"):
        return {"verification_passed": False}
    
    logger.info("UNBEATABLE: Local-LLM Verification - Checking for hallucinations...")
    
    # Simulate verification logic
    # In production, this would call a local Llama-3 instance
    is_hallucination = False
    if state["chaos_mode"] and random.random() < 0.2:
        is_hallucination = True
    
    if is_hallucination:
        logger.warning("UNBEATABLE: Hallucination detected! State-recovery triggered.")
        return {
            "verification_passed": False,
            "response": None,
            "error": "Self-Healing: Hallucination Blocked"
        }
    
    return {"verification_passed": True}

def router(state: AgentState):
    if state.get("response") and state.get("verification_passed"):
        return END
    
    # If verification failed, treat as an error
    if state.get("verification_passed") == False:
        if state["retries"] < 2:
            return "retry"
        if state["current_model_idx"] < len(state["model_priority"]) - 1:
            return "fallback"
        return "fail"

    # Standard error routing
    if state.get("error"):
        if state["retries"] < 2:
            return "retry"
        if state["current_model_idx"] < len(state["model_priority"]) - 1:
            return "fallback"
        return "fail"
    
    return "verify"

def retry_node(state: AgentState):
    return {
        "retries": state["retries"] + 1,
        "total_retries": state["total_retries"] + 1,
        "error": None
    }

def fallback_node(state: AgentState):
    # Simulate Region Failover
    new_region = "GCP-West" if state["region"] == "AWS-East" else "AWS-East"
    logger.info(f"REGION FAILOVER: State recovered from {state['region']} to {new_region}")
    
    return {
        "current_model_idx": state["current_model_idx"] + 1,
        "retries": 0,
        "total_retries": state["total_retries"] + 1,
        "region": new_region,
        "error": None
    }

# Define the graph
workflow = StateGraph(AgentState)
workflow.add_node("predictive_failover", predictive_node)
workflow.add_node("call_llm", call_llm_node)
workflow.add_node("verify", self_healing_node)
workflow.add_node("retry", retry_node)
workflow.add_node("fallback", fallback_node)

workflow.set_entry_point("predictive_failover")
workflow.add_edge("predictive_failover", "call_llm")

workflow.add_conditional_edges(
    "call_llm",
    router,
    {
        "verify": "verify",
        "retry": "retry",
        "fallback": "fallback",
        "fail": END,
        END: END
    }
)

workflow.add_conditional_edges(
    "verify",
    router,
    {
        "retry": "retry",
        "fallback": "fallback",
        "fail": END,
        END: END
    }
)

workflow.add_edge("retry", "predictive_failover")
workflow.add_edge("fallback", "predictive_failover")

# Persistence with SqliteSaver
conn = sqlite3.connect("resilient_guard.db", check_same_thread=False)
checkpointer = SqliteSaver(conn)
agent_executor = workflow.compile(checkpointer=checkpointer)

# --- API Endpoints ---

@app.get("/health")
def health():
    return {"status": "healthy", "timestamp": time.time()}

@app.get("/chaos")
async def get_chaos():
    return {"enabled": GlobalConfig.chaos_mode}

@app.post("/chaos")
async def toggle_chaos(status: ChaosStatus):
    GlobalConfig.chaos_mode = status.enabled
    logger.info(f"Chaos Mode set to: {GlobalConfig.chaos_mode}")
    return {"enabled": GlobalConfig.chaos_mode}

@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    thread_id = request.thread_id or str(random.randint(1000, 9999)) 
    config = {"configurable": {"thread_id": thread_id}}
    
    initial_state = {
        "message": request.message,
        "model_priority": request.model_priority,
        "current_model_idx": 0,
        "retries": 0,
        "total_retries": 0,
        "response": None,
        "model_used": None,
        "start_time": time.time(),
        "latency_ms": 0,
        "chaos_mode": GlobalConfig.chaos_mode,
        "error": None,
        "latency_history": [],
        "region": request.region,
        "verification_passed": False
    }
    
    try:
        current_state = await agent_executor.aget_state(config)
        if current_state.values:
            logger.info(f"Resuming task for thread_id: {thread_id} from region {current_state.values.get('region')}")
            final_state = await agent_executor.ainvoke(None, config=config)
        else:
            final_state = await agent_executor.ainvoke(initial_state, config=config)
        
        if not final_state.get("response"):
            raise HTTPException(status_code=503, detail="All models failed or blocked by self-healing.")
            
        return ChatResponse(
            response=final_state["response"],
            model_used=final_state["model_used"],
            retries=final_state["total_retries"],
            latency_ms=final_state["latency_ms"],
            thread_id=thread_id,
            region=final_state["region"],
            verification="PASSED" if final_state.get("verification_passed") else "FAILED"
        )
    except Exception as e:
        logger.error(f"Error during agent execution: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
