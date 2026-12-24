<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate(['username' => ['required', 'string'], 'password' => ['required', 'string']]);
        if (!Auth::attempt(['username' => $data['username'], 'password' => $data['password'], 'is_active' => true])) {
            throw ValidationException::withMessages(['username' => ['Username atau password salah.']]);
        }
        $request->session()->regenerate();
        return response()->json(['user' => $this->userPayload($request->user())]);
    }

    public function me(Request $request) { return response()->json(['user' => $this->userPayload($request->user()->load('outlet'))]); }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return response()->noContent();
    }

    private function userPayload($user): array
    {
        $user->loadMissing('outlet');
        return ['id' => $user->id, 'name' => $user->name, 'role' => $user->role, 'outlet' => ['id' => $user->outlet->id, 'name' => $user->outlet->name]];
    }
}
