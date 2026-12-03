from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Response
from pydantic import BaseModel, Field

from config.database import get_db
from config.recruitment import get_recruitment_config
from models import interview
from routes.recruitment_officers import get_current_recruitment_officer


router = APIRouter()
manage = APIRouter(prefix="/manage", dependencies=[Depends(get_current_recruitment_officer)])
GroupNumber = Annotated[int, Path(ge=1, le=99)]


class CheckIn(BaseModel):
    application_id: int = Field(gt=0)


class CallNext(BaseModel):
    number: int = Field(gt=0)


@router.get("/board")
def board(response: Response, db=Depends(get_db), config=Depends(get_recruitment_config)):
    response.headers["Cache-Control"] = "no-store"
    return interview.called_numbers(db, config.cycle)


@manage.get("")
def workbench(response: Response, db=Depends(get_db), config=Depends(get_recruitment_config)):
    response.headers["Cache-Control"] = "no-store"
    return {
        "cycle": config.cycle,
        "groups": interview.list_groups(db, config.cycle),
        "entries": interview.list_entries(db, config.cycle),
    }


@manage.put("/groups/{group}")
def create_group(group: GroupNumber, db=Depends(get_db), config=Depends(get_recruitment_config)):
    interview.create_group(db, config.cycle, group)
    return {"group_number": group}


@manage.post("/groups/{group}/check-in")
def check_in(group: GroupNumber, body: CheckIn, db=Depends(get_db), config=Depends(get_recruitment_config)):
    try:
        return {"number": interview.check_in(db, config.cycle, group, body.application_id)}
    except interview.InterviewNotFound as exc:
        raise HTTPException(404, str(exc)) from exc


@manage.post("/groups/{group}/call")
def call_next(group: GroupNumber, body: CallNext, db=Depends(get_db), config=Depends(get_recruitment_config)):
    try:
        interview.call_next(db, config.cycle, group, body.number)
    except interview.InterviewConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    return {"number": body.number, "status": "called"}


@manage.post("/entries/{number}/{action}")
def change_status(number: int, action: Literal["pass", "requeue", "complete"], db=Depends(get_db), config=Depends(get_recruitment_config)):
    try:
        new_status = interview.change_status(db, config.cycle, number, action)
    except interview.InterviewNotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except interview.InterviewConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    return {"number": number, "status": new_status}


router.include_router(manage)
