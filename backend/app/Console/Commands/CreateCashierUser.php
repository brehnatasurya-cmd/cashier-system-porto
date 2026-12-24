<?php

namespace App\Console\Commands;

use App\Models\Outlet;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class CreateCashierUser extends Command
{
    protected $signature = 'cashier:user';
    protected $description = 'Create the first outlet and cashier account without demo data';

    public function handle(): int
    {
        $outletName = $this->ask('Outlet name');
        $name = $this->ask('Cashier name');
        $username = $this->ask('Login username');
        $password = $this->secret('Login password (minimum 12 characters)');
        if (!$outletName || !$name || !$username || strlen((string) $password) < 12) {
            $this->error('All fields are required and the password must contain at least 12 characters.');
            return self::FAILURE;
        }
        if (User::where('username', $username)->exists()) {
            $this->error('That username is already in use.');
            return self::FAILURE;
        }
        DB::transaction(function () use ($outletName, $name, $username, $password): void {
            $outlet = Outlet::create(['name' => $outletName]);
            User::create(['outlet_id' => $outlet->id, 'name' => $name, 'username' => $username, 'password' => $password, 'role' => 'admin', 'is_active' => true]);
        });
        $this->info('Outlet and administrator account created.');
        return self::SUCCESS;
    }
}
