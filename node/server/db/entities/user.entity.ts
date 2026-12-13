// Laravel's auth table. The Node app authenticates from env credentials (single
// admin), but the entity stays mapped so the schema remains untouched.
import { EntitySchema } from 'typeorm';

export interface User {
    id: number;
    name: string;
    email: string;
    emailVerifiedAt: Date | null;
    password: string;
    rememberToken: string | null;
    createdAt: Date | null;
    updatedAt: Date | null;
}

export const UserEntity = new EntitySchema<User>({
    name: 'User',
    tableName: 'users',
    columns: {
        id: { type: Number, primary: true, generated: true },
        name: { type: String, length: 255 },
        email: { type: String, length: 255 },
        emailVerifiedAt: { type: Date, name: 'email_verified_at', nullable: true },
        password: { type: String, length: 255 },
        rememberToken: { type: String, name: 'remember_token', length: 100, nullable: true },
        createdAt: { type: Date, name: 'created_at', nullable: true },
        updatedAt: { type: Date, name: 'updated_at', nullable: true }
    },
    indices: [
        { name: 'users_email_unique', columns: ['email'], unique: true }
    ]
});
