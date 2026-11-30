'use client';
import React from 'react';
import Image from 'next/image';

export function BrandFullLogo({ width = 180, height = 180, className = '' }) {
  return (
    <Image
      src="/mazdoormitra-logo.png"
      alt="MazdoorMitra — Voice. Proof. Payment. Protection."
      width={width}
      height={height}
      priority
      className={`object-contain select-none ${className}`}
    />
  );
}

export function BrandEmblem({ size = 40, className = '' }) {
  return (
    <Image
      src="/mazdoormitra-emblem.png"
      alt="MazdoorMitra Logo"
      width={size}
      height={size}
      priority
      className={`object-contain rounded-full select-none ${className}`}
    />
  );
}
