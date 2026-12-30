terraform {
  required_version = ">= 1.5"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}

# Static external IP
resource "google_compute_address" "selva" {
  name   = "selva-compute-ip"
  region = var.region
  labels = var.labels
}

# Effective domain: user-supplied if set, otherwise <dashed-ip>.sslip.io.
# sslip.io is a public wildcard DNS service — `1-2-3-4.sslip.io` always
# resolves to 1.2.3.4, so Let's Encrypt can issue a real cert without any
# manual DNS step.
locals {
  domain = var.domain != "" ? var.domain : "${replace(google_compute_address.selva.address, ".", "-")}.sslip.io"

  # gcloud-managed SSH public key. Created automatically the first time
  # you run `gcloud compute ssh`. Injecting it into instance metadata at
  # create time avoids the "publickey rejected" race after every VM
  # recreate (gcloud's metadata sync is best-effort).
  ssh_pub_key = file(pathexpand("~/.ssh/google_compute_engine.pub"))

  # Where Identity-Aware Proxy's TCP tunnels come from. Fixed by Google.
  iap_range = "35.235.240.0/20"
}

# Firewall: only 80 (ACME HTTP-01 challenge + redirect) and 443 (HTTPS) are
# public; SSH goes through Identity-Aware Proxy. The app process binds to
# 127.0.0.1:3000 inside the VM — never reachable from the network. Caddy is the
# single ingress.
resource "google_compute_firewall" "selva_web" {
  name    = "selva-allow-web"
  network = "default"

  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }

  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["selva-compute"]
}

resource "google_compute_firewall" "selva_ssh" {
  name    = "selva-allow-ssh-iap"
  network = "default"

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }

  source_ranges = [local.iap_range]
  target_tags   = ["selva-compute"]
}

# GCP's `default` network comes with default-allow-ssh and default-allow-rdp at
# priority 65534, outside this state. This outranks them for these VMs only, so
# other VMs in the project keep their access. It has to stay above 1000, the
# priority of the allow rules, or it blocks the IAP tunnel too.
resource "google_compute_firewall" "selva_deny_admin" {
  name     = "selva-deny-admin"
  network  = "default"
  priority = 1100

  deny {
    protocol = "tcp"
    ports    = ["22", "3389"]
  }

  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["selva-compute", "selva-scratch"]
}

# VM instance
resource "google_compute_instance" "selva" {
  name         = "selva-compute-app"
  machine_type = var.machine_type
  zone         = var.zone
  labels       = var.labels

  tags = ["selva-compute", "http-server", "https-server"]

  boot_disk {
    initialize_params {
      image  = "ubuntu-os-cloud/ubuntu-2204-lts"
      size   = 20
      type   = "pd-standard"
      labels = var.labels
    }
  }

  network_interface {
    network = "default"
    access_config {
      nat_ip = google_compute_address.selva.address
    }
  }

  metadata = {
    ssh-keys = "${var.ssh_user}:${local.ssh_pub_key}"
  }

  metadata_startup_script = templatefile("${path.module}/startup.sh.tpl", {
    public_ip                 = google_compute_address.selva.address
    ssh_user                  = var.ssh_user
    domain                    = local.domain
    acme_email                = var.acme_email != "" ? var.acme_email : "admin@${local.domain}"
    tenancy                   = var.tenancy
    auth_provider             = var.auth_provider
    data_provider             = var.data_provider != "" ? var.data_provider : (var.auth_provider == "header" ? "local" : var.auth_provider)
    storage_provider          = var.storage_provider != "" ? var.storage_provider : (var.auth_provider == "header" ? "local" : var.auth_provider)
    bootstrap_admin_email     = var.bootstrap_admin_email
    supabase_url              = var.supabase_url
    supabase_anon_key         = var.supabase_anon_key
    supabase_service_role_key = var.supabase_service_role_key
  })

  service_account {
    scopes = ["cloud-platform"]
  }
}
