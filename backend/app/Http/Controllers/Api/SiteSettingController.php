<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class SiteSettingController extends Controller
{
    private const LOGIN_IMAGE_KEY = 'login_image_path';

    public function showLoginImage()
    {
        return response()->json(['image_url' => $this->publicImageUrl(
            SiteSetting::where('key', self::LOGIN_IMAGE_KEY)->value('value')
        )]);
    }

    public function updateLoginImage(Request $request)
    {
        abort_unless($request->user()->role === 'admin', 403);

        $data = $request->validate([
            'image' => ['sometimes', 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'remove_image' => ['required', 'boolean'],
        ]);

        $setting = SiteSetting::firstOrNew(['key' => self::LOGIN_IMAGE_KEY]);
        $oldPath = $setting->value;

        if ($request->hasFile('image')) {
            $setting->value = $request->file('image')->store('branding', 'public');
        } elseif ($request->boolean('remove_image')) {
            $setting->value = null;
        }

        $setting->save();

        if ($oldPath && $oldPath !== $setting->value && !preg_match('#^https?://#i', $oldPath)) {
            Storage::disk('public')->delete($oldPath);
        }

        return response()->json(['image_url' => $this->publicImageUrl($setting->value)]);
    }

    private function publicImageUrl(?string $path): ?string
    {
        return $path ? asset(Storage::disk('public')->url($path)) : null;
    }
}
