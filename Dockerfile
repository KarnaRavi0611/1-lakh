# Use an official Python runtime as a parent image
FROM python:3.10-slim

# Set the working directory in the container
WORKDIR /app

# Copy the requirements file into the container
# We'll create a simple one here
RUN echo "fastapi==0.104.1\nuvicorn==0.24.0\ntenacity==8.2.3\npydantic==2.5.2\nlanggraph\nlangchain-openai\nlanggraph-checkpoint-sqlite" > requirements.txt

# Install any needed packages specified in requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy the backend code into the container
COPY ./backend /app/backend

# Make port 8000 available to the world outside this container
EXPOSE 8000

# Run main.py when the container launches
CMD ["python", "backend/main.py"]
