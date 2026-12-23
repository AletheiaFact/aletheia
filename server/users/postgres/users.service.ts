import { Injectable } from "@nestjs/common";
import type { IUsersService } from "../../interfaces/users.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresUsersService implements IUsersService {
    findAll(..._args: any[]): Promise<any[]> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.findAll")
        );
    }

    getAllUsers(..._args: any[]): Promise<any[]> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.getAllUsers")
        );
    }

    register(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.register")
        );
    }

    getById(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.getById")
        );
    }

    getByEmail(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.getByEmail")
        );
    }

    getByOryId(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.getByOryId")
        );
    }

    registerPasswordChange(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "UsersService.registerPasswordChange"
            )
        );
    }

    deleteAccount(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.deleteAccount")
        );
    }

    updateUser(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "UsersService.updateUser")
        );
    }
}
