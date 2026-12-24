<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $fillable = ['order_id', 'method', 'amount', 'received_amount', 'change_amount', 'paid_at'];
    protected function casts(): array { return ['amount' => 'integer', 'received_amount' => 'integer', 'change_amount' => 'integer', 'paid_at' => 'datetime']; }
    public function order(): BelongsTo { return $this->belongsTo(Order::class); }
}
