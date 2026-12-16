```mermaid
erDiagram
    user ||--o{ post : "(id) - (authorId)"
    post ||--o{ comment : "(id) - (postId)"
    user ||--o{ session : "(id) - (userId)"
    user ||--o{ account : "(id) - (userId)"
    user {
        string id PK
        string email UK
        string name
        boolean emailVerified
        string image
        datetime createdAt
        datetime updatedAt
    }
    post {
        string id PK
        string title
        string body
        boolean published
        datetime createdAt
        string authorId FK
    }
    comment {
        string id PK
        string body
        string postId FK
    }
    session {
        string id PK
        datetime expiresAt
        string token UK
        datetime createdAt
        datetime updatedAt
        string ipAddress
        string userAgent
        string userId FK
    }
    account {
        string id PK
        string accountId
        string providerId
        string userId FK
        string accessToken
        string refreshToken
        string idToken
        datetime accessTokenExpiresAt
        datetime refreshTokenExpiresAt
        string scope
        string password
        datetime createdAt
        datetime updatedAt
    }
    verification {
        string id PK
        string identifier
        string value
        datetime expiresAt
        datetime createdAt
        datetime updatedAt
    }
```