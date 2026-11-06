from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class State(StrEnum):
    PENDING = 'PENDING'
    PLANNED = 'PLANNED'
    RUNNING = 'RUNNING'
    VERIFYING = 'VERIFYING'
    SUCCEEDED = 'SUCCEEDED'
    FAILED = 'FAILED'
    CANCELED = 'CANCELED'
    INTERRUPTED = 'INTERRUPTED'


TRANSITIONS = {
    State.PENDING: {State.PLANNED, State.CANCELED},
    State.PLANNED: {State.RUNNING, State.CANCELED},
    State.RUNNING: {State.VERIFYING, State.FAILED, State.CANCELED, State.INTERRUPTED},
    State.VERIFYING: {State.SUCCEEDED, State.FAILED, State.CANCELED, State.INTERRUPTED},
}
ACTIVE = (State.RUNNING, State.VERIFYING)


class ProjectInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: str = Field(min_length=1, max_length=80)

    @field_validator('name')
    @classmethod
    def clean(cls, value):
        value = value.strip()
        if not value or any(ord(c) < 32 for c in value):
            raise ValueError('Enter a nonempty project name without control characters.')
        return value


class TaskInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    request: str = Field(min_length=1, max_length=8000)
    agent_id: Literal['demo'] = 'demo'

    @field_validator('request')
    @classmethod
    def clean(cls, value):
        if not value.strip():
            raise ValueError('Enter a development task.')
        return value.strip()


class FileRecord(BaseModel):
    path: str
    action: Literal['created', 'modified'] = 'created'
    bytes: int
    sha256: str


class AgentReport(BaseModel):
    schema_version: int = 1
    task_id: str
    agent_id: str
    work_performed: list[str] = Field(default_factory=list)
    files: list[FileRecord] = Field(default_factory=list)
    commands_executed: list[list[str]] = Field(default_factory=list)
    test_outcomes: list[dict] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    completion_status: str = 'RUNNING'
    recommended_next_action: str = 'Run independent verification.'
