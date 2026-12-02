from pathlib import Path

from pydantic import EmailStr, Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
    )

    app_name: str = "Salarite Virtual HR API"
    database_path: Path = Path("salarite.sqlite3")
    jwt_secret: SecretStr | None = None
    jwt_ttl_minutes: int = Field(default=60, ge=5, le=1440)
    auth_cookie_secure: bool = False
    frontend_origin: str = "http://localhost:3000"
    api_origin: str = "http://127.0.0.1:8000"
    demo_employer_email: EmailStr = "employer@example.com"
    demo_hr_email: EmailStr = "hr@example.com"
    demo_employer_password: SecretStr | None = None
    demo_hr_password: SecretStr | None = None

    @field_validator("jwt_secret")
    @classmethod
    def validate_jwt_secret(cls, value: SecretStr | None) -> SecretStr | None:
        if value is not None and len(value.get_secret_value().encode()) < 32:
            raise ValueError("JWT_SECRET must contain at least 32 bytes")
        return value

    @property
    def sqlite_path(self) -> Path:
        return BACKEND_DIR / self.database_path
