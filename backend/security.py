
from passlib.context import CryptContext

# Password hashing configuration
pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

# Convert normal password into hashed password
def hash_password(password: str):
    return pwd_context.hash(password)
