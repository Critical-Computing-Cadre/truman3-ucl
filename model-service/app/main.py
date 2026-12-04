import os
import secrets
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Annotated

import torch
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from transformers import AutoModelForSequenceClassification, AutoTokenizer


@dataclass(frozen=True)
class Settings:
    model_id: str
    model_revision: str
    threshold: float
    positive_label_index: int
    max_input_tokens: int
    device: str
    api_key: str

    @classmethod
    def from_environment(cls):
        required = [
            'MODEL_ID',
            'MODEL_REVISION',
            'CLASSIFIER_THRESHOLD',
            'POSITIVE_LABEL_INDEX',
            'MAX_INPUT_TOKENS',
            'CLASSIFIER_API_KEY'
        ]
        missing = [name for name in required if not os.getenv(name)]
        if missing:
            raise RuntimeError(f'Missing required environment variables: {", ".join(missing)}')

        threshold = float(os.environ['CLASSIFIER_THRESHOLD'])
        if not 0 <= threshold <= 1:
            raise RuntimeError('CLASSIFIER_THRESHOLD must be between 0 and 1.')

        positive_label_index = int(os.environ['POSITIVE_LABEL_INDEX'])
        if positive_label_index < 0:
            raise RuntimeError('POSITIVE_LABEL_INDEX must be zero or greater.')

        max_input_tokens = int(os.environ['MAX_INPUT_TOKENS'])
        if max_input_tokens < 1:
            raise RuntimeError('MAX_INPUT_TOKENS must be greater than zero.')

        return cls(
            model_id=os.environ['MODEL_ID'],
            model_revision=os.environ['MODEL_REVISION'],
            threshold=threshold,
            positive_label_index=positive_label_index,
            max_input_tokens=max_input_tokens,
            device=os.getenv('CLASSIFIER_DEVICE', 'cpu'),
            api_key=os.environ['CLASSIFIER_API_KEY']
        )


class ClassifyRequest(BaseModel):
    requestId: str = Field(min_length=1, max_length=100)
    stimulusId: str = Field(min_length=1, max_length=100)
    text: str = Field(min_length=1, max_length=5000)


class ClassifyResponse(BaseModel):
    requestId: str
    stimulusId: str
    status: str
    label: str
    score: float
    threshold: float
    model: str
    modelVersion: str


class ModelRuntime:
    def __init__(self, settings):
        self.settings = settings
        self.tokenizer = AutoTokenizer.from_pretrained(
            settings.model_id,
            revision=settings.model_revision
        )
        self.model = AutoModelForSequenceClassification.from_pretrained(
            settings.model_id,
            revision=settings.model_revision
        )
        if settings.positive_label_index >= self.model.config.num_labels:
            raise RuntimeError('POSITIVE_LABEL_INDEX is outside the model label range.')
        self.model.to(settings.device)
        self.model.eval()

    def classify(self, text):
        inputs = self.tokenizer(
            text,
            return_tensors='pt',
            truncation=True,
            max_length=self.settings.max_input_tokens
        )
        inputs = {name: tensor.to(self.settings.device) for name, tensor in inputs.items()}
        with torch.inference_mode():
            logits = self.model(**inputs).logits[0]
            probabilities = torch.softmax(logits, dim=-1)
        score = float(probabilities[self.settings.positive_label_index].item())
        label = 'sexist' if score >= self.settings.threshold else 'not_sexist'
        return label, score


runtime = None


@asynccontextmanager
async def lifespan(app):
    global runtime
    runtime = ModelRuntime(Settings.from_environment())
    yield
    runtime = None


app = FastAPI(title='Truman sexism classifier', version='1.0.0', lifespan=lifespan)


def require_api_key(authorization: Annotated[str | None, Header()] = None):
    if runtime is None:
        raise HTTPException(status_code=503, detail='Model is not ready.')
    expected = f'Bearer {runtime.settings.api_key}'
    if authorization is None or not secrets.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail='Invalid API key.')


@app.get('/health')
def health():
    return {'ready': runtime is not None}


@app.post('/v1/classify', response_model=ClassifyResponse)
def classify(request: ClassifyRequest, authorization: Annotated[str | None, Header()] = None):
    require_api_key(authorization)
    label, score = runtime.classify(request.text)
    return ClassifyResponse(
        requestId=request.requestId,
        stimulusId=request.stimulusId,
        status='ok',
        label=label,
        score=score,
        threshold=runtime.settings.threshold,
        model=runtime.settings.model_id,
        modelVersion=runtime.settings.model_revision
    )
