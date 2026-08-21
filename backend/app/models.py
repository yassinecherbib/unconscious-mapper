"""
Pydantic models for the Jungian analysis JSONB shape and complexes.
These are used to validate AI output before any DB write.
"""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class Symbol(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=40)
    significance: str = Field(min_length=1, max_length=500)


class Archetype(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    confidence: float = Field(ge=0.0, le=1.0)
    evidence: str = Field(min_length=1, max_length=500)
    projection_status: Optional[Literal["projected", "integrating", "ambiguous"]] = None


class SymbolArchetypeAttribution(BaseModel):
    symbol: str = Field(min_length=1, max_length=100)
    archetype: str = Field(min_length=1, max_length=80)
    confidence: float = Field(ge=0.0, le=1.0)
    evidence: str = Field(min_length=1, max_length=500)


class Emotion(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    valence: float = Field(ge=-1.0, le=1.0)
    intensity: float = Field(ge=0.0, le=1.0)


class AnalysisResult(BaseModel):
    symbols: list[Symbol] = Field(max_length=8)
    archetypes: list[Archetype] = Field(max_length=3)
    emotions: list[Emotion] = Field(max_length=4)
    themes: list[str] = Field(max_length=5)
    compensation_axis: Optional[str] = Field(default=None, max_length=800)
    ego_strength_signal: Optional[int] = Field(default=None, ge=1, le=6)
    lysis_assessment: Optional[Literal["resolved", "unresolved", "ambiguous"]] = None
    jungian_summary: str = Field(min_length=1, max_length=1500)
    connections_to_previous: list[str] = Field(max_length=5)
    symbol_archetype_attributions: list[SymbolArchetypeAttribution] = Field(
        default_factory=list,
        max_length=8,
    )


class AnalysisFailure(BaseModel):
    error: Literal[
        "analysis_timeout",
        "rate_limited",
        "provider_unavailable",
        "invalid_output",
        "analysis_failed",
    ]
    retryable: bool
    message: str = Field(min_length=1, max_length=240)


class Complex(BaseModel):
    name: str
    summary: str
    symbols: list[str]
    overdetermined_symbols: Optional[list[str]] = None
    affective_core: Optional[str] = None
    projection_status: Optional[str] = None     # "projection" | "integrating" | "ambiguous"
    golden_shadow: Optional[bool] = None
    golden_shadow_owned: Optional[bool] = None
    individuation_note: Optional[str] = None


class AmplificationQuestion(BaseModel):
    symbol: str = Field(min_length=1, max_length=100)
    question: str = Field(min_length=1, max_length=240)


class AmplificationResult(BaseModel):
    symbols_to_amplify: list[AmplificationQuestion] = Field(max_length=3)


class IntegrationRiskFlag(BaseModel):
    present: bool
    severity: Optional[str] = None
    evidence: Optional[str] = None


class ShadowBypassFlag(BaseModel):
    present: bool
    form: Optional[str] = None   # "avoidance" | "golden_shadow_inflation" | "both"
    severity: Optional[str] = None
    evidence: Optional[str] = None


class IntegrationRiskResult(BaseModel):
    spiritual_inflation: IntegrationRiskFlag
    ego_dissolution_without_regrounding: IntegrationRiskFlag
    shadow_bypassing: ShadowBypassFlag
    premature_closure: IntegrationRiskFlag
    integration_guidance: str
    overall_risk_level: str  # "none" | "low" | "moderate" | "high"


class LongitudinalResult(BaseModel):
    individuation_arc_summary: str
    dynamic_shadow_tracker: str
    transpersonal_integration_state: str
    clinical_risk_advisory: Optional[str] = None
